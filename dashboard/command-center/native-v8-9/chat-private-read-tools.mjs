import {isCommercialTask,requestCommercial,readCommercial} from './commercial-chat.mjs';
import {clientMediaWorkbookLink} from './chat-autonomy.mjs';
// Existing authenticated workspace data only. No model route selection,
// provider credentials, new authority or arbitrary destinations. Isolated
// from the large chat shell to keep its reviewed-source size bound intact.
import * as quotaAtlas from './mission-atlas.mjs';
import {artifactPage,validArtworkProvenance,artworkStatus,ownerTechnicalRecord} from './operator-workspace.mjs';
import {workforceEvidence,ownerWorkforceNext} from './workforce-job-detail.mjs';
const groundedTime=(v,now)=>Number.isSafeInteger(v)&&v>0&&v<=now+60000;
const groundedRecent=(v,now,age=300000)=>groundedTime(v,now)&&now-v<=age;
const groundedText=(v,limit=120)=>typeof v==='string'?v.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,limit):'';
// Metadata is not prose. Keep exact titles, IDs and hashes in the
// underlying reference/receipt; do not use machine data as display labels.
export function ownerFacingTitle(value,fallback='Saved deliverable'){
 const raw=typeof value==='string'?value.trim():'',title=groundedText(value);
 if(!title||title.startsWith('Fix repository file '))return fallback;
 if(/^investigate verified github discovery run-\d+/i.test(title))return 'Review recent development activity';
 const fields=raw.split(',').map(x=>x.trim().replace(/^"|"$/g,''));
 const schema=fields.length>=3&&fields.slice(0,3).every(x=>/^[a-z][a-z0-9_]*$/i.test(x))&&fields.some(x=>x.includes('_'));
 if(schema)return /\bhandoff_step\b/i.test(raw)?'Saved handoff worksheet':fallback;
 if(/^\s*[\[{<]|(?:^|\s)(?:run|job|task|build)[-_]\d{5,}\b|\b[0-9a-f]{16,}\b|(?:^|\s)-?\d+\.\d+\s*,\s*-?\d+\.\d+(?:\s|$)/i.test(raw)||/\b[a-z][a-z\d]*(?:_[a-z\d]+){2,}\b/i.test(raw))return fallback;
 return title;
}
const ownerFileTitle=f=>ownerFacingTitle(f?.title,f?.artifact_type==='csv'||f?.artifact_type==='recovered_csv'?'Saved worksheet':'Saved deliverable');
const ownerWorkTitle=r=>/^[a-f0-9]{40}$/.test(r?.applied_commit||'')&&groundedText(r.source_result_title)?ownerFacingTitle(r.source_result_title,ownerFacingTitle(r?.title,'Internal engineering work')):
 ownerFacingTitle(r?.title,ownerTechnicalRecord(r)?'Internal engineering work':'Recorded assignment');
const groundedCount=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const groundedStamp=v=>new Date(v).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
const defaultProviderNames=quotaAtlas.PROVIDERS.map(p=>[p.id==='cloudflare'?'cloudflare-ai':p.id,p.label]);
  function groundedLiveCatalog(c,now,PROVIDERS){
    if(c?.source!=='registered_private_railway_chat'||c.transport!=='hosted_omniroute'||c.mac_required!==false||
      !Array.isArray(c.models)||c.models.length>100||typeof c.online!=='boolean'||new Set(c.models).size!==c.models.length)return null;
    if(c.stopped===true)return c.online===false&&c.models.length===0?{stopped:true}:null;
    if(c.online!==true||!c.models.length||!Number.isSafeInteger(c.last_seen_at)||c.last_seen_at>now+5000||now-c.last_seen_at>45000)return null;
    const counts=new Map();
    for(const model of c.models){
      if(typeof model!=='string'||! /^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/.test(model))return null;
      const provider=model.split('/')[0];if(!model.includes('/')||model.endsWith('/')||!(provider==='bazaarlink'&&model==='bazaarlink/qwen/qwen3.7-flash:free')&&!PROVIDERS.some(p=>p[0]===provider))return null;
      counts.set(provider,(counts.get(provider)||0)+1);
    }
    return {stopped:false,counts,models:c.models.length,at:c.last_seen_at};
  }
  export function groundedProviders(data,usage,now,catalog=null,PROVIDERS=defaultProviderNames,view=null){
    const live=groundedLiveCatalog(catalog,now,PROVIDERS);
    const valid=data?.source==='private_hosted_route_admission'&&data.mac_required===false&&groundedRecent(data.observed_at,now)&&Array.isArray(data.providers);
    if(!valid&&!live)throw Error('provider_snapshot_unavailable');
    const rows=valid?data.providers.filter(p=>p&&groundedText(p.provider)&&(p.selectable_routes===null||groundedCount(p.selectable_routes)!==null)):PROVIDERS.map(([provider])=>({provider,selectable_routes:null}));
    if(valid&&(rows.length!==data.providers.length||new Set(rows.map(p=>p.provider)).size!==rows.length))throw Error('provider_snapshot_invalid');
    if(rows.some(p=>['owner_paused','cooldown','stopped'].includes(p.state)&&(live&&!live.stopped?live.counts.has(p.provider):!live&&p.selectable_routes>0)))throw Error('provider_snapshots_conflict');
    const selected=rows.filter(p=>!p.workforce_only&&p.selectable_routes>0),unknown=rows.filter(p=>!p.workforce_only&&p.selectable_routes===null).length;
    const chatRows=rows.filter(p=>!p.workforce_only);
    const workforceOnly=valid?rows.filter(p=>p.workforce_only===true&&p.selectable_routes>0&&!['owner_paused','cooldown','stopped'].includes(p.state)).length:0;
    if(live&&!live.stopped&&rows.some(p=>p.workforce_only===true&&live.counts.has(p.provider)))throw Error('provider_snapshots_conflict');
    const lines=live?.stopped?['STOP is active. No model submission is currently allowed.']:
      live? [live.counts.size+' providers have '+live.models+' selectable free model'+(live.models===1?'':'s')+' in Ask ROVOR’s current catalog.',
        'Confirmed selectable models: '+live.models+'.']:
      selected.length?[unknown?selected.length+' providers have confirmed selectable free routes; '+unknown+' provider readings are not yet verified.':selected.length+' of '+chatRows.length+' reported chat providers currently have selectable free routes.',
        'Confirmed selectable models: '+selected.reduce((n,p)=>n+p.selectable_routes,0)+'.']:
      ['No current selectable route is confirmed by this reading. That is not a count of saved OmniRoute connections.'];
    if(!live?.stopped&&workforceOnly)lines.push(workforceOnly+' additional provider'+(workforceOnly===1?' is':'s are')+' selectable for employee work only, not Ask ROVOR chat.');
    if(!live)lines.push('Live chat catalog unavailable; chat-capable route admission is not live chat availability.');
    let inventoryBrief=null;const states=[];
    if(usage?.source==='hosted_omniroute_saved_usage'&&groundedTime(usage.observed_at,now)&&Array.isArray(usage.connection_inventory)){
      const known=usage.connection_inventory.filter(p=>groundedCount(p.connection_count)!==null&&groundedCount(p.enabled_count)!==null);
      if(known.length===usage.connection_inventory.length){
        inventoryBrief='Last saved inventory: '+known.filter(p=>p.connection_count>0).length+' configured, '+known.filter(p=>p.enabled_count>0).length+' enabled.';
        lines.push('Last saved connection inventory: '+known.filter(p=>p.connection_count>0).length+' configured providers, '+known.filter(p=>p.enabled_count>0).length+' enabled providers (as of '+new Date(usage.observed_at).toLocaleString()+').');
      }
    }
    const display=live&&!live.stopped?[...PROVIDERS,...(live.counts.has('bazaarlink')||rows.some(p=>p.provider==='bazaarlink')?[['bazaarlink','BazaarLink']]:[]),...([['kilo','Kilo Gateway'],['requesty','Requesty'],['clodfree','CLōD'],['orcafree','OrcaRouter']].filter(([provider])=>rows.some(p=>p.provider===provider&&p.workforce_only===true)))].map(([provider])=>rows.find(p=>p.provider===provider)||{provider,selectable_routes:null}):rows;
    for(const p of display){
      const name=p.provider==='orcafree'?'OrcaRouter':p.provider==='clodfree'?'CLōD':p.provider==='requesty'?'Requesty':p.provider==='kilo'?'Kilo Gateway':p.provider==='bazaarlink'?'BazaarLink':PROVIDERS.find(x=>x[0]===p.provider)?.[1]||groundedText(p.provider);
      const n=p.workforce_only?p.selectable_routes:live&&!live.stopped?live.counts.get(p.provider)||0:p.selectable_routes;
      const state=live?.stopped?'dispatch stopped':p.state==='owner_paused'?'paused':p.state==='cooldown'?'in cooldown':p.state==='stopped'?'dispatch stopped':
        n>0?p.workforce_only?'public workforce only · '+(p.output_count_30d||0)+' verified $0 outputs · '+n+' selectable workforce model'+(n===1?'':'s'):n+' selectable route'+(n===1?'':'s'):live?'not in current chat catalog':p.state==='awaiting_live_check'&&p.verified_policy_routes>0?'Free route configured; live connection check pending':p.state==='no_current_free_policy'?'No current verified free route':n===null?'selectability unverified':'no verified selectable route';
      states.push({provider:p.provider,name,state,selectable:!p.workforce_only&&n>0&&!live?.stopped&&!['owner_paused','cooldown','stopped'].includes(p.state)});
      lines.push('• '+name+': '+state+'.');
      if(live&&!live.stopped&&n>0&&!p.workforce_only){
        const exact=catalog.models.filter(id=>id.startsWith(p.provider+'/'));
        lines.push('  '+exact.slice(0,4).join(' · ')+(exact.length>4?' · '+(exact.length-4)+' more':''));
      }
    }
    lines.push((live?.stopped?'Read from the authenticated chat STOP state.':live?'Read from the authenticated live chat catalog at '+groundedStamp(live.at)+'.':'Read from private route admission at '+groundedStamp(data.observed_at)+'.')+' A selectable route is not proof of current quota or successful inference.');
    if(live&&!live.stopped)lines.push('Type Use followed by a provider or an exact listed model to select it. Use Smart restores automatic selection; neither command sends inference.');
    const text=lines.join('\n');if(!view)return text;
    const focus=states.find(p=>p.provider===view.provider),available=states.filter(p=>p.selectable).map(p=>p.name);
    const count=live&&!live.stopped?live.counts.size:selected.length,models=live&&!live.stopped?live.models:selected.reduce((n,p)=>n+p.selectable_routes,0);
    const first=live?.stopped?'STOP active. No model submissions.':focus?focus.name+': '+focus.state+'.':view.provider?'Current selectability for '+(quotaAtlas.providerLabels[view.provider]||PROVIDERS.find(x=>x[0]===view.provider)?.[1]||'that provider')+' is unverified.':count?count+' provider'+(count===1?'':'s')+' selectable ('+models+' free route'+(models===1?'':'s')+').'+(!live&&unknown?' '+unknown+' unverified.':''):'No current selectable route confirmed. Saved connections are separate.';
    const overviewAvailability=view.overview&&live&&!live.stopped&&!view.provider?count+' provider'+(count===1?'':'s')+' available for chat'+(workforceOnly?'; '+workforceOnly+' additional for employee work':'')+'.':first;
    const brief=[overviewAvailability,!view.provider&&!view.overview&&!live?.stopped&&available.length?(live?'Available: ':'Admitted chat routes: ')+available.join(', ')+'.':null].filter(Boolean);
    if(!live?.stopped&&!view.provider){
      if(workforceOnly&&!(view.overview&&live))brief.push(workforceOnly+' additional provider'+(workforceOnly===1?'':'s')+' for employee work only.');
      if(!live)brief.push('Live chat availability is unverified.');
    }
    if(!live?.stopped&&!view.overview)brief[0]+=' Remaining quota is not verified.';
    return {text,brief:brief.join('\n')};
  }
// A status snapshot carries the exact displayed assignment and separate
// event times. It is local conversation context, not model input or new work.
const eventTime=(v,at)=>Number.isSafeInteger(v)&&v>0&&v<=at?v:null;
const fullStamp=v=>new Date(v).toLocaleString([], {year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
function workReference(row,at){
 const job=row&&groundedText(row.employee)&&groundedText(row.title)?{
  id:typeof row.id==='string'&&/^[a-z0-9][a-z0-9-]{0,149}$/.test(row.id)?row.id:null,
  employee:groundedText(row.employee),title:groundedText(row.title),state:groundedText(row.state),
  ...(/^[a-f0-9]{40}$/.test(row.applied_commit||'')&&eventTime(row.applied_at,at)?{applied_commit:row.applied_commit,applied_at:row.applied_at,source_result_title:groundedText(row.source_result_title)}:{}),
  created_at:eventTime(row.created_at,at),started_at:eventTime(row.started_at,at),finished_at:eventTime(row.finished_at,at)}:null;
 return {kind:'workforce',observed_at:at,job};
}
function validWorkReference(ref,now){
 if(ref?.kind!=='workforce'||!groundedTime(ref.observed_at,now))return null;
 if(ref.job===null)return ref;
 const row=workReference(ref.job,ref.observed_at).job;
 return row&&row.employee===ref.job?.employee&&row.title===ref.job?.title?{kind:'workforce',observed_at:ref.observed_at,job:row}:null;
}
function describedTime(reference){
 const r=reference.job;if(!r)return '';
 const at=r.finished_at||r.started_at||r.created_at;
 return at?(r.finished_at?'Finished: ':r.started_at?'Started: ':'Queued: ')+fullStamp(at)+'.':'Assignment timestamp not recorded.';
}
function explainReference(ref,prefix='I was referring to'){
 const j=ref.job;
 return j?prefix+' '+j.employee+'’s assignment: '+ownerWorkTitle(j)+'. State in that reading: '+(j.applied_commit?'applied on main':j.state.replaceAll('_',' '))+'.\n'+
  [j.created_at?'Queued: '+fullStamp(j.created_at)+'.':null,j.started_at?'Started: '+fullStamp(j.started_at)+'.':null,j.finished_at?'Finished: '+fullStamp(j.finished_at)+'.':null].filter(Boolean).join('\n')+
  (!j.created_at&&!j.started_at&&!j.finished_at?'The assignment event time was not recorded.':'')+'\nLedger checked: '+fullStamp(ref.observed_at)+'.':
  'I was referring to the workforce status checked at '+fullStamp(ref.observed_at)+'. No specific assignment was shown.';
}
async function previousPrivateReply(previous,get,now){
 const fileRef=previous?.reference;
 if(fileRef?.kind==='files'&&fileRef.items?.length===1&&fileId.test(fileRef.items[0]?.id||'')&&artHash.test(fileRef.items[0]?.sha256||'')&&fileText(fileRef.items[0]?.title)&&groundedTime(fileRef.observed_at,now)){
  const f=fileRef.items[0],at=groundedTime(f.finished_at,now)&&f.finished_at<=fileRef.observed_at?f.finished_at:null;
  return {text:'The earlier reading referred to your saved file: '+ownerFacingTitle(f.title,'Saved deliverable')+'.'+(at?' Saved: '+fullStamp(at)+'.':' Saved time not confirmed.')+' Index checked: '+fullStamp(fileRef.observed_at)+'.',reference:fileRef};
 }
 const saved=validWorkReference(previous?.reference,now);
 if(saved)return {text:explainReference(saved),reference:saved};
 const text=typeof previous?.content==='string'?previous.content.trim():'';
 const brief=typeof previous?.brief==='string'?previous.brief.trim():text;
 const match=/(?:^|\n)(?:Latest recorded(?: assignment)?|Current(?: recorded assignment)?):\s*([^:\n]{1,50}):\s*([^\n]+?)\s+—\s+[^\n]+/i.exec(brief);
 if(match){
  // Older saved messages didn't retain the exact assignment's event times.
  // Match that displayed employee AND title, never just the newest job.
  try{
   const d=await get('/api/hud/workforce/status'),at=d?.admission?.observed_at;
   if(d?.source==='existing_cloudflare_hud_gemini_workforce'&&d.mac_required===false&&groundedRecent(at,now)&&Array.isArray(d.items)){
    const matches=d.items.filter(r=>groundedText(r.employee)===match[1].trim()&&groundedText(r.title)===match[2].trim());
    if(matches.length===1){const ref=workReference(matches[0],at);return {text:explainReference(ref,'The earlier answer referred to the matching saved record for'),reference:ref};}
   }
  }catch{}
  return {text:'The earlier answer was about '+match[1].trim()+'’s assignment: '+match[2].trim()+'. It did not save the actual assignment time, and I could not uniquely match it in the current ledger. I won’t substitute a different assignment.',unavailable:true};
 }
 const replyAt=eventTime(previous?.recordedAt,now);
 return {text:'I was referring to this preceding private reading:\n'+(brief||text||'No saved text was available.')+
  (replyAt?'\nThat reply was recorded at '+fullStamp(replyAt)+'. That is the reply time, not proof of when the underlying event occurred.':'')};
}
  export function groundedWork(data,intent,now,view=false){
    const a=data?.admission;
    if(data?.source!=='existing_cloudflare_hud_gemini_workforce'||data.mac_required!==false||typeof data.enabled!=='boolean'||
       a?.source!=='read_only_private_D1'||!groundedRecent(a.observed_at,now)||
       !['queued_jobs','running_or_uncertain','pending_reviews','rolling_day_attempts'].every(k=>groundedCount(a[k])!==null)||a.provider_limited!==true&&groundedCount(a.rolling_day_limit)===null||!Array.isArray(data.items))
      throw Error('workforce_snapshot_unavailable');
    const h=data.hosted_presence;
    const online=h?.source==='authenticated_private_hosted_policy'&&h.contact_fresh===true&&groundedRecent(h.last_contact_at,now,120000);
    const rows=data.items.filter(r=>r&&groundedText(r.title)&&groundedText(r.employee)&&(!intent.employee||r.employee===intent.employee));
    const labels={queued:'Queued',running:'Running',uncertain:'Outcome uncertain',needs_review:'Saved · internal checks',succeeded:'Succeeded',failed:'Failed',cancelled:'Cancelled'};
    if(intent.revisionStatus===true){
      const active=rows.filter(r=>['running','queued','uncertain'].includes(r.state));
      const corrections=active.filter(r=>/^correct\b|\brevision\b|\bcorrection\b/i.test(r.title));
      let text;
      if(!data.enabled)text='Workforce is paused. No revision is being dispatched.';
      else if(!online)text='Current workforce contact is not verified. I cannot confirm any revision in progress.';
      else if(a.running_or_uncertain===0&&a.queued_jobs===0)text='No employee revision or assignment is currently running or queued. Earlier rejected work is history, not active work.';
      else if(corrections.length)text='Current confirmed correction assignments:\n'+corrections.slice(0,5).map(r=>groundedText(r.employee)+' · '+groundedText(r.title)+' — '+labels[r.state]).join('\n');
      else text='No specific revision is confirmed. Current work: '+(active.length?active.slice(0,5).map(r=>groundedText(r.employee)+' · '+groundedText(r.title)+' — '+labels[r.state]).join('; '):a.queued_jobs+' queued, '+a.running_or_uncertain+' running or uncertain.')+'.';
      return view?{text,brief:text}:text;
    }
    if(intent.roster===true){
      const roster=data.roster;
      if(!Array.isArray(roster)||roster.length!==8||new Set(roster.map(x=>x.name)).size!==8||roster.some(x=>!groundedText(x.name)||!groundedText(x.role)))throw Error('workforce_roster_unavailable');
      const lines=roster.map(x=>{const job=rows.find(r=>r.employee===x.name&&['queued','running','uncertain'].includes(r.state));return x.name+' · '+x.role+' — '+(job?labels[job.state]+': '+groundedText(job.title):'No current assignment in the ledger')+'.';});
      const text='ROVOR has '+roster.length+' named employees. Current recorded assignments:\n'+lines.join('\n');
      return view?{text,brief:text}:text;
    }

    const order=r=>r.state==='running'?0:r.state==='queued'?1:2;
    const shown=rows.slice().sort((a,b)=>order(a)-order(b)||(Number(b.created_at)||0)-(Number(a.created_at)||0)).slice(0,5);
    const summary=[data.enabled?'Workforce dispatch is enabled.':'Workforce dispatch is stopped.',
      online?'Hosted worker contact is current.':'Current hosted worker contact is not verified.',
      'Jobs: '+a.queued_jobs+' queued, '+a.running_or_uncertain+' running or uncertain.',
      a.provider_limited===true?'Attempts in the rolling day: '+a.rolling_day_attempts+' · governed by verified free provider availability.':'Attempts in the rolling day: '+a.rolling_day_attempts+' / '+a.rolling_day_limit+'.'];
    let diagnosis=null;const waiting=[];
    if(intent.diagnose===true){
      const model=workforceEvidence(data,now);if(!model)throw Error('workforce_snapshot_unavailable');
      const next=ownerWorkforceNext(model);diagnosis=next.title+'. '+next.detail;summary.unshift(diagnosis);
    }

    if(data.enabled&&Number.isSafeInteger(a.source_requests_waiting)&&a.source_requests_waiting>0&&a.source_requests_waiting<=12&&
       Number.isSafeInteger(a.oldest_source_request_at)&&a.oldest_source_request_at>0&&a.oldest_source_request_at<=a.observed_at)
      {waiting.push(a.source_requests_waiting+' saved source edit'+(a.source_requests_waiting===1?'':'s'));
      summary.push(a.source_requests_waiting+' source edit request'+(a.source_requests_waiting===1?' is':'s are')+' saved and waiting for automatic pickup. No repeated instruction is needed.');}
    if(data.enabled&&Number.isSafeInteger(a.typed_requests_waiting)&&a.typed_requests_waiting>0&&a.typed_requests_waiting<=20&&
       Number.isSafeInteger(a.oldest_typed_request_at)&&a.oldest_typed_request_at>0&&a.oldest_typed_request_at<=a.observed_at)
      {waiting.push(a.typed_requests_waiting+' saved written assignment'+(a.typed_requests_waiting===1?'':'s'));
      summary.push(a.typed_requests_waiting+' written assignment'+(a.typed_requests_waiting===1?' is':'s are')+' saved for automatic worker pickup.');}

    if(a.provider_limited!==true&&data.enabled&&online&&a.priority_reserve_active===true&&Number.isSafeInteger(a.background_attempt_limit)&&a.background_attempt_limit>0&&
       a.rolling_day_attempts>=a.background_attempt_limit&&a.rolling_day_attempts<a.rolling_day_limit&&a.priority_queued_jobs===0&&
       !(a.source_requests_waiting>0)&&Number.isSafeInteger(a.earliest_background_slot_at)&&a.earliest_background_slot_at>a.observed_at&&a.earliest_background_slot_at<=a.observed_at+86400001)
      summary.push('Routine discovery next eligible '+new Date(a.earliest_background_slot_at).toLocaleString()+'. '+(a.rolling_day_limit-a.rolling_day_attempts)+' attempts remain reserved for requested work and source repairs; actual free-route checks still apply.');

    const used=groundedCount(a.background_attempts),limit=groundedCount(a.background_attempt_limit);
    const bounded=a.provider_limited!==true&&used!==null&&limit>0&&used<=a.rolling_day_attempts&&limit<=a.rolling_day_limit;
    const routineFull=bounded&&used>=limit;
    const slot=a.earliest_background_slot_at;
    const nextWindow=Number.isSafeInteger(slot)&&slot>Math.max(now,a.observed_at)&&slot<=a.observed_at+86400001;
    const capacity=!data.enabled||!online||!routineFull?'':'Background work has used '+used+' of '+limit+' attempts.'+
      (nextWindow?' Next eligible '+new Date(slot).toLocaleString([], {weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'})+'.':'')+
      (a.priority_reserve_active===true&&a.rolling_day_attempts<a.rolling_day_limit?' Requested work has a separate reserve.':'');
    if(capacity)summary.push(capacity);
    if(intent.employee)summary.push(intent.employee+' — '+(shown.length?'recent recorded work:':'no work returned in this recent ledger.'));
    else if(shown.length)summary.push('Recent recorded work:');
    const rowSummary=(r,owner=false)=>{
      const verdict=r.applied_commit?'Applied on main':r.superseded_commit?'Independently superseded':r.native_source_resolution?'Not applied; other work can continue':r.state==='needs_review'&&r.human_review==='passed'?'Accepted result':r.state==='needs_review'&&r.human_review==='failed'?'Not accepted':r.state==='needs_review'&&r.walter_verdict==='walter_accepted'?'Walter reviewed':labels[r.state]||'State unverified';
      return groundedText(r.employee)+': '+(owner?ownerWorkTitle(r):groundedText(r.title))+' — '+verdict+'.';
    };
    const check=data.supervisor?.latest_source_check;
    const latestCheck=intent.employee==='Walter'&&!rows.some(r=>['running','queued','uncertain'].includes(r.state))&&
      check?.source==='verified_independent_source_check'&&['Mike','Jane','Saul','Gus','Hank','Gale','Jesse'].includes(check.employee)&&
      groundedText(check.title)&&groundedTime(check.checked_at,now)&&['accepted','needs_revision'].includes(check.decision)&&
      ['blocked','deployed','merged','not_confirmed'].includes(check.publication)&&check.checked_at>Math.max(0,...rows.map(r=>Number(r.finished_at||r.created_at)||0));
    const checkBrief=latestCheck?'No current Walter assignment in this reading. Latest recorded check: Walter checked '+check.employee+'’s “'+ownerFacingTitle(check.title,'engineering improvement')+'”. '+
      (check.publication==='blocked'?'Release blocked; not deployed.':check.publication==='deployed'?'Improvement deployed.':check.publication==='merged'?'Merged; deployment unconfirmed.':check.decision==='needs_revision'?'Needs improvement.':'Publishing not confirmed.')+' Finished: '+new Date(check.checked_at).toLocaleString()+'.':null;
    if(checkBrief)summary.push(checkBrief);
    for(const r of shown)summary.push('• '+rowSummary(r));
    summary.push('Read from the private workforce ledger at '+groundedStamp(a.observed_at)+'.');
    const text=summary.join('\n');if(!view)return text;
    const jobs=a.queued_jobs+' queued, '+a.running_or_uncertain+' running or uncertain.';
    const contact=online?'worker connected':'worker contact unverified';
    const visiblePendingPublication=new Set(rows.filter(r=>r.state==='needs_review'&&r.source_write_state==='opened'&&Number.isSafeInteger(r.source_write_pr)&&r.source_write_pr>0&&groundedTime(r.source_write_at,now)&&r.source_write_at<=a.observed_at&&!r.applied_commit&&!r.superseded_commit&&!r.native_source_resolution).map(r=>r.source_write_pr)).size;
    const pendingPublication=!intent.employee&&Number.isSafeInteger(a.source_publications_pending)&&a.source_publications_pending>=0&&a.source_publications_pending<=1000?a.source_publications_pending:visiblePendingPublication;
    const workState=!data.enabled?'STOP active':!online?'Workforce status unknown':
      a.running_or_uncertain>0?'Workforce active or unconfirmed':a.queued_jobs>0?'Workforce queued':pendingPublication>0?'Publication pending':'Workforce idle';
    const header=workState+'; '+contact+'. '+jobs;
    const queueBrief=(a.running_or_uncertain===0?(a.queued_jobs?'No employee assignment is running. '+a.queued_jobs+' waiting.':'No employee assignment is running or queued.'):a.running_or_uncertain+' assignment'+(a.running_or_uncertain===1?' is':'s are')+' running or awaiting confirmation'+(a.queued_jobs?'; '+a.queued_jobs+' waiting':'')+'.')+(pendingPublication?' '+pendingPublication+' change'+(pendingPublication===1?'':'s')+' awaiting publication confirmation.':'');
    const supervisor=data.supervisor,supervisorBrief=supervisor?.source==='walter_internal_supervisor'&&['accepted','needs_revision','reviewing','unconfirmed'].every(k=>groundedCount(supervisor[k])!==null)?' '+supervisor.accepted+' results accepted by Walter, '+supervisor.reviewing+' being checked, '+supervisor.needs_revision+' need improvement.':'';
    const overviewHeader=(!data.enabled?'STOP is active. ':!online?'Worker contact is unverified. ':'')+queueBrief+supervisorBrief+(capacity?' '+capacity:'');
    const eligible=r=>!ownerTechnicalRecord(r)&&r.human_review!=='failed'&&!['walter_escalated','quality_gate_rejected'].includes(r.supervisor_disposition)&&r.walter_verdict!=='walter_escalated';
    const accepted=r=>r.human_review==='passed'||r.walter_verdict==='walter_accepted'||r.supervisor_disposition==='walter_accepted';
    const ordered=rows.slice().sort((a,b)=>order(a)-order(b)||(Number(b.created_at)||0)-(Number(a.created_at)||0));
    const active=shown.find(r=>['running','queued','uncertain'].includes(r.state));
    // Prefer reviewed, useful work over the most recent internal check.
    const meaningful=ordered.filter(r=>eligible(r)&&!/^investigate verified github discovery run-/i.test(r.title)&&ownerWorkTitle(r)!=='Recorded assignment');
    const latest=intent.kind==='overview'?(meaningful.find(accepted)||meaningful[0]||null):shown[0];
    const picked=active||latest;
    let brief;
    if(intent.employee){
      brief=[diagnosis||checkBrief||(!picked?'No recent recorded assignment for '+intent.employee+' in this ledger.':(active?'Current recorded assignment: ':'Latest recorded assignment: ')+rowSummary(picked,true)),diagnosis&&picked?rowSummary(picked,true):null,(!online||!data.enabled)?header:null].filter(Boolean);
      if(online&&data.enabled&&!active&&!checkBrief&&a.queued_jobs===0&&a.running_or_uncertain===0)brief.unshift('No current assignment for '+intent.employee+'.');
      const latestApplied=ordered.filter(r=>/^[a-f0-9]{40}$/.test(r.applied_commit||'')&&groundedTime(r.applied_at,now)).sort((a,b)=>b.applied_at-a.applied_at)[0];
      if(latestApplied&&latestApplied!==picked)brief.push('Latest change on main: '+rowSummary(latestApplied,true));
    }else brief=[intent.kind==='overview'?overviewHeader:header,diagnosis|| (waiting.length?waiting.join(' and ')+' waiting for pickup.':picked?(active?'Current: ':'Latest recorded: ')+rowSummary(picked,true):null)].filter(Boolean);
    const result=latestCheck?null:ordered.filter(r=>r.state==='needs_review'&&eligible(r)&&!/^investigate verified github discovery run-/i.test(r.title)&&r.error_code!=='native_tool_call_recorded'&&/^[a-z0-9][a-z0-9-]{0,149}$/.test(r.id||'')&&/^[a-f0-9]{64}$/.test(r.output_sha256||'')).sort((a,b)=>Number(accepted(b))-Number(accepted(a))||(Number(b.finished_at)||0)-(Number(a.finished_at)||0))[0];
    const reference=workReference(!latestCheck&&picked&&brief.some(line=>line.includes(rowSummary(picked,true)))?picked:null,a.observed_at);
    if(reference.job){const index=brief.findIndex(line=>line.includes(rowSummary(picked,true)));brief[index]+=' '+describedTime(reference);}
    // A normal owner overview is a useful-work briefing, not a system ledger.
    // The exact ledger and capacity readings still appear in Details and explicit questions.
    const ordinaryOverview=intent.kind==='overview'&&intent.decisions!==true;
    const ownerRecord=result||latest||null;
    const ownerLead=result?
      (accepted(result)?'Reviewed work you can open: ':'Saved work still being checked: ')+ownerFileTitle(result)+' — '+groundedText(result.employee)+'.':
      latest?'Recorded work: '+ownerWorkTitle(latest)+' — '+groundedText(latest.employee)+'. No verified file link in this reading.':
      'No verified saved deliverable was returned in this reading.';
    const ownerState=(!data.enabled?'Workforce is paused. ':!online?'Workforce connection could not be confirmed. ':'')+queueBrief+
      (routineFull&&data.enabled&&online?' Background work is waiting for its next available slot.':'');
    const ownerBrief=ordinaryOverview?[ownerLead,ownerState].join('\n'):null;
    const ownerReference=ordinaryOverview?workReference(ownerRecord,a.observed_at):reference;
    return {text,brief:brief.join('\n'),reference:ownerReference,...(ownerBrief?{ownerBrief}:{}),...(result?{links:[{label:ownerFileTitle(result),href:'/api/hud/workforce/artifact/'+result.id+'/'+result.output_sha256}]}:{})};
  }
  export function groundedProjects(data,now,view=false){
    if(data?.source!=='private_d1_project_library'||!groundedRecent(data.observed_at,now)||!Array.isArray(data.items))throw Error('projects_snapshot_unavailable');
    const rows=data.items.filter(p=>p&&groundedText(p.title));
    if(!rows.length){const text='No projects are recorded in the private project library as of '+groundedStamp(data.observed_at)+'.';return view?{text,brief:text}:text;}
    // Use current, revision-bound operational evidence on every owner-facing
    // surface. The owner-managed milestone flags remain available in the plan.
    const cp=data.creative_progress,creativeKeys=['creative-templates','creative-animation','creative-commercial'];
    const creativeStates={verified:'ready',blocked:'needs internal work',executing:'in progress',queued:'waiting',ready:'waiting',waiting_for_review:'being checked'};
    const creativeVerified=p=>cp?.project_id==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'&&cp.project_id===p?.id&&cp.revision===p.revision&&Array.isArray(cp.actions)&&cp.actions.length===3&&creativeKeys.every(key=>cp.actions.filter(x=>x?.action===key&&Object.hasOwn(creativeStates,x.state)).length===1);
    const bp=data.business_progress,businessVerified=p=>bp?.project_id==='a8c81b20-2dd6-4cf6-a839-881339d22901'&&bp.project_id===p?.id&&bp.revision===p.revision&&p.stage==='active'&&bp.toolchain_verified===true&&Number.isSafeInteger(bp.checked_at)&&bp.checked_at>0&&bp.checked_at<=data.observed_at&&data.observed_at-bp.checked_at<=900000;
    const mp=data.client_progress,mediaVerified=p=>mp?.project_id==='1cefd927-4346-4b7e-8fe0-0c84b77a51a1'&&mp.project_id===p?.id&&mp.revision===p.revision&&p.stage==='active'&&mp.media_handoff_verified===true&&Number.isSafeInteger(mp.checked_at)&&mp.checked_at>0&&mp.checked_at<=data.observed_at&&data.observed_at-mp.checked_at<=900000;
    const checkpointText=p=>creativeVerified(p)?creativeKeys.map((key,i)=>['Planning files','Animation handoff','Delivery checklist'][i]+' — '+creativeStates[cp.actions.find(x=>x.action===key).state]).join('; '):businessVerified(p)?'Core employee tools verified':mediaVerified(p)?'Media handoff files verified':null;
    const lines=[rows.length+' recorded project'+(rows.length===1?'':'s')+'.'];
    for(const p of rows.slice(0,6)){
      const done=groundedCount(p.milestones_done),total=groundedCount(p.milestones_total);
      lines.push('• '+groundedText(p.title)+' — '+(groundedText(p.stage)||'stage unverified')+(checkpointText(p)?' · '+checkpointText(p):done!==null&&total!==null&&done<=total?' · '+done+'/'+total+' milestones recorded complete':'')+'.');
    }
    if(rows.length>6)lines.push('Showing the first six returned projects.');
    const q=data.business_quality;
    if(q&&['reviewing','independently_reviewed','needs_revision','unreviewable'].includes(q.state)&&Number.isSafeInteger(q.parts)&&q.parts>=0&&q.parts<=4&&Number.isSafeInteger(q.accepted)&&q.accepted>=0&&q.accepted<=q.parts)lines.push(q.state==='independently_reviewed'?'Gus’s website package passed independent review of every part.':q.state==='needs_revision'?'Gus’s saved package needs a correction before independent approval.':q.state==='unreviewable'?'Gus’s saved package cannot be independently verified in the current bounded review.':'Gus’s saved website package: '+q.accepted+'/'+q.parts+' parts independently accepted; no owner approval required to continue the review.');
    const deadlines=data.deadline_agenda;
    if(groundedCount(deadlines?.total)!==null&&deadlines.total)lines.push(deadlines.total+' open milestone deadline'+(deadlines.total===1?'':'s')+' recorded.');
    lines.push('Read from the private project library at '+groundedStamp(data.observed_at)+'.');
    const text=lines.join('\n');if(!view)return text;
    const brief=rows.length+' recorded project'+(rows.length===1?'':'s')+': '+lines[1].replace(/^• /,'')+(rows.length>1?'\n'+lines[2].replace(/^• /,''):'')+(rows.length>2?' '+(rows.length-2)+' more in the full reading.':'');
    const rank={high:0,normal:1,low:2};
    const focus=rows.filter(p=>Object.hasOwn(rank,p.priority)&&['active','quality','review','draft'].includes(p.stage))
     .sort((a,b)=>rank[a.priority]-rank[b.priority])[0];
    const done=groundedCount(focus?.milestones_done),total=groundedCount(focus?.milestones_total);
    const focusLine=focus?(focus.priority==='high'?'High priority':'Open project')+' · '+groundedText(focus.title,70)+
     (focus.stage==='review'?' awaits feedback':focus.stage==='quality'?' is in quality checks':'')+
     (checkpointText(focus)?' · '+checkpointText(focus):done!==null&&total>0&&done<=total?' · '+done+'/'+total+' milestones complete':'')+'.':null;
    const ownerProject=focus||rows[0],ownerDone=groundedCount(ownerProject.milestones_done),ownerTotal=groundedCount(ownerProject.milestones_total);
    const verifiedActions=creativeVerified(ownerProject),verifiedBusiness=businessVerified(ownerProject),verifiedMedia=mediaVerified(ownerProject);
    const ownerFocus=(focus&&focus.priority==='high'?'Priority project: ':'Project: ')+ownerFacingTitle(ownerProject.title,'Saved project')+
      (!verifiedActions&&!verifiedBusiness&&!verifiedMedia&&ownerDone!==null&&ownerTotal>0&&ownerDone<=ownerTotal?' — '+ownerDone+' of '+ownerTotal+' milestones complete':'')+'.'+
      (verifiedActions?'\nProject checkpoints: '+checkpointText(ownerProject)+'.':verifiedBusiness?'\nCore employee tools verified: terminal build, public reference research, editable document and project link. Private app access remains separate.':verifiedMedia?'\nMedia handoff files verified: manifest, export checklist and crosswalk. Actual client media and approvals remain unverified.':'');
    return {text,brief,focusLine,ownerFocus};
  }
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
    return {text:lines.join('\n'),brief:(fresh?'Saved GitHub main: ':'Current GitHub state unverified. Last saved main: ')+snap.head_sha.slice(0,12)+'. '+snap.recent_success_run_ids.length+' successful and '+snap.failed_run_ids.length+' failed sampled runs (may be superseded). This is not live deployment proof.',unavailable:!fresh,links:snap.recent_commit_shas.map((id,i)=>({label:(i===0?'Open main commit ':'Open commit ')+id.slice(0,12),href:'https://github.com/TeamRovor/rovor-video-engine/commit/'+id}))};
  }
export function groundedCapacity(usage,direct,intent,now=Date.now(),atlas=quotaAtlas,admission=null){
    // Reuse the exact same source, consistency, age, reset and estimate
    // exclusion validators as the Connection Center. No separate quota math.
    const model=atlas.deriveHostedAtlas(usage,now),limits=atlas.measuredHostedLimits(model,now);
    const open=atlas.directOpenRouterAllowance(direct,now),lastOpen=atlas.lastReportedOpenRouterAllowance(direct,now),lastHosted=atlas.lastReportedHostedLimits(model,now);
    const known=[],unknown=[],activity=[],historical=[],chatActivity=[],employeeActivity=[],capacityBrief=[];
    const chat=atlas.recordedChatUsage(admission?.chat_recorded_usage,now),employee=atlas.hostedAdmissionEvidence(admission,now);
    const supplemental=['bazaarlink','kilo','requesty','clodfree','orcafree'].filter(id=>employee?.rows.some(r=>r.provider===id)||chat?.has(id));
    const providers=Array.isArray(intent.providers)&&intent.providers.length?intent.providers:[...atlas.PROVIDERS.map(p=>p.id),...supplemental];
    const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
    for(const id of providers){
      const name=atlas.PROVIDERS.find(p=>p.id===id)?.label||(id==='bazaarlink'?'BazaarLink':id==='kilo'?'Kilo Gateway':id==='requesty'?'Requesty':id==='clodfree'?'CLōD':id==='orcafree'?'OrcaRouter':null);
      if(!name)continue;
      const readings=limits.filter(q=>q.provider===id);
      if(id==='openrouter'&&open&&!readings.some(q=>q.label==='Requests / day'))readings.push({...open,provider:id,name,label:'Free requests / day (direct account)',currency:null,direct:true});
      if(!readings.length)unknown.push(name);
      const old=lastHosted.filter(q=>q.provider===id);
      if(id==='openrouter'&&lastOpen&&!readings.some(q=>q.label==='Requests / day'))old.push({...lastOpen,label:'Free requests / day (direct account)',currency:null});
      for(const q of old)historical.push('• '+name+' · '+q.label+': '+number(q.left)+' / '+number(q.total)+(q.currency?' '+q.currency:'')+' reported left at '+new Date(q.observedAt).toLocaleString()+'. Current remaining allowance is unknown.');

      for(const q of readings){
        capacityBrief.push(name+' · '+q.label+': '+number(q.left)+' / '+number(q.total)+(q.currency?' '+q.currency:'')+' left.'+(q.reset===null?' Reset unknown.':' Resets '+new Date(q.reset).toLocaleString()+'.')+(q.direct?' Separate direct account, not verified hosted access.':q.currency?' Account budget, not free entitlement.':''));
        known.push('• '+name+' · '+q.label+': '+number(q.left)+' / '+number(q.total)+(q.currency?' '+q.currency:'')+' left; '+number(q.used)+' used. '+(q.reset===null?'Reset not reported.':'Reset '+new Date(q.reset).toLocaleString()+'.')+' Read '+new Date(q.observedAt).toLocaleString()+'.'+(q.direct?' Separate direct account, not verified hosted access.':q.currency?' Account budget, not free inference entitlement.':''));
      }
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
    const refresh=atlas.hostedRefreshSummary?.(usage,now);if(refresh)lines.push(refresh);
    const ceilings=providers.includes('gemini')?atlas.boundGeminiProjectLimits?.(direct,now):null;
    if(ceilings)lines.push('Gemini verified project ceilings (not remaining allowance):',...ceilings.rows.map(q=>'• '+number(q.limit)+' '+q.unit.replace('_',' ')+' / '+q.window+(q.location?' · '+q.location:'')+'; read '+new Date(ceilings.observedAt).toLocaleString()+'.'));
    const samples=providers.includes('gemini')?atlas.boundGeminiProjectSampleInfo?.(direct,now):null;
    if(samples){lines.push('Gemini quota metadata: '+samples.status);if(samples.rows.length)lines.push('Actual project Monitoring samples (not current remaining allowance):',...samples.rows.map(r=>'• '+number(r.usage)+' '+r.unit.replace('_',' ')+' sampled; reported limit gauge '+number(r.limit)+'; ended '+new Date(r.endedAt).toLocaleString()+'.'));else if(samples.monitoringState)lines.push('No verified project Monitoring sample.');}

    if(historical.length)lines.push('Last reported account readings (historical, not current capacity):',...historical);
    if(activity.length){
      lines.push('Saved OmniRoute activity (retained connection history, not remaining quota; '+new Date(model.observedAt).toLocaleString()+'):',...activity);
    }
    if(employeeActivity.length)lines.push('Verified employee output receipts (30 days, separate from OmniRoute logs):',...employeeActivity);
    if(chatActivity.length)lines.push('Recorded Ask AI replies (separate from OmniRoute log history; older replies were not backfilled):',...chatActivity);
    lines.push('Limits have different units and cannot be added into one free-credit total. Cloudflare neuron estimates are not exact account allowance.');
    const brief=capacityBrief.slice(0,3);
    if(unknown.length)brief.push((unknown.length<=3?unknown.join(', '):unknown.length+' providers')+': remaining allowance unknown, not zero.');
    if(!known.length&&!unknown.length)brief.push('No current exact remaining allowance is verified.');
    if(!known.length&&providers.length===1&&(employeeActivity.length||chatActivity.length))brief.push((employeeActivity[0]||chatActivity[0]).replace(/^• /,'')+' Recorded usage is not remaining quota.');
    return {text:lines.join('\n'),brief:brief.join('\n'),unavailable:known.length===0,links:[{label:'Provider usage and limits',href:'/usage?view=cloud'}]};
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
      return {...result,brief:(receipt.state==='reused'?'Recent readings reused.':'Provider readings refreshed.')+'\n'+(result.brief||result.text),text:(receipt.state==='reused'&&usage.observed_at===receipt.observed_at?'Recent hosted reading reused':'Hosted provider readings updated')+' · '+new Date(usage.observed_at).toLocaleString()+'. No inference.\n\n'+result.text,refreshConfirmed:true};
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
 const employee=filePeople.includes(intent.employee)?intent.employee:null,query=employee||intent.query||null;
 if(data?.source!=='private_d1_artifact_index'||intent.videos&&data.view!=='ready'||!groundedRecent(data.observed_at,now,300000)||!Array.isArray(data.items)||data.items.length>24||
    (query&&(typeof query!=='string'||query.length>80||data.query!==query)))throw Error('files_snapshot_unavailable');
 if(intent.ready&&!artifactPage(data,query||'',now,'ready'))throw Error('files_snapshot_invalid');
 const candidates=data.items.filter(f=>!employee||f?.employee===employee);
 if(candidates.some(f=>!fileId.test(f?.id||'')||!artHash.test(f.output_sha256||'')||!fileText(f.title)||!fileText(f.employee))||new Set(candidates.map(f=>f.id)).size!==candidates.length)throw Error('files_snapshot_invalid');
 const handoffs={Jesse:'Draft a reusable 2D animation rig and timing handoff',Gale:'Draft a reusable Blender scene and asset delivery manifest'};
 if(intent.handoff&&(!employee||!Object.hasOwn(handoffs,employee)))throw Error('invalid_handoff');
 const safe=candidates.filter(f=>!ownerTechnicalRecord(f)&&f.human_review!=='failed');
 // One exact media registry keeps listing, validation and playback labels in sync.
 const mediaVideoLabels=Object.freeze({'Original product animation with soundtrack':'product animation with soundtrack','Original ROVOR studio motion ident':'ROVOR studio motion ident','Revised ROVOR studio motion ident':'ROVOR studio motion revision','ROVOR Digital connected presence commercial':'ROVOR Digital commercial'});
 const knownMedia=f=>f.artifact_type==='media_mp4'&&Object.hasOwn(mediaVideoLabels,f.title);
 const motion=f=>knownMedia(f)||f.artifact_type==='blender_archive'&&['Original Blender product motion clip','Portrait Blender product motion clip'].includes(f.title)||
  f.artifact_type==='terminal_archive'&&f.title==='ROVOR brand motion clip';
 const play=f=>({label:f.artifact_type==='media_mp4'?'Play '+mediaVideoLabels[f.title]:f.title==='ROVOR brand motion clip'?'Play ROVOR logo animation':f.title==='Portrait Blender product motion clip'?'Play portrait product animation':'Play product animation',href:'/api/hud/tools/'+(f.artifact_type==='media_mp4'?'media':'terminal')+'-preview/'+f.id+'/'+f.output_sha256});
 const audioQuery=intent.ready&&intent.preview===true&&['narration','original soundtrack','original background music'].includes(intent.query)?intent.query:null;
 const rows=audioQuery?safe.filter(f=>audioQuery==='narration'?f.artifact_type==='voice_wav':f.artifact_type==='audio_wav'&&f.title===(audioQuery==='original soundtrack'?'Original soundtrack for Blender product motion':'Original background music')):intent.videos?safe.filter(f=>motion(f)&&(intent.query==='motion clip'||(intent.query==='product motion clip'?['Original Blender product motion clip','Original product animation with soundtrack'].includes(f.title):f.title.toLowerCase().endsWith(intent.query)))):intent.handoff?safe.filter(f=>f.title===handoffs[employee]):safe;
 if(intent.ready&&!rows.length)return {text:'No finished deliverables found. Drafts are under Files → All saved work.',links:[]};
 if(intent.handoff&&!rows.length)return {text:'No matching handoff from '+employee+' was found in the latest saved files. No file was validated.',links:[],unavailable:true};
 if(!rows.length)return {text:intent.videos?'No saved videos were found.':intent.query?'No saved deliverable matching “'+fileText(intent.query,80)+'” was found.':employee?'No saved deliverables for '+employee+' were returned by the private file index.':'No saved workforce deliverables were returned by the private file index.',links:[]};
 const mediaFile=f=>knownMedia(f)&&/^[a-f0-9]{32}$/.test(f.id)&&Number.isSafeInteger(f.bytes)&&f.bytes>=4096&&f.bytes<=1572864;
 const audioFile=f=>/^[a-f0-9]{32}$/.test(f.id)&&(f.artifact_type==='audio_wav'&&(f.title==='Original background music'?[384044,768044,1152044].includes(f.bytes):f.title==='Original soundtrack for Blender product motion'&&f.bytes===441044)||f.artifact_type==='voice_wav'&&Number.isSafeInteger(f.bytes)&&f.bytes>=4844&&f.bytes<=576044);
 const recovered=f=>['recovered_csv','recovered_html'].includes(f.artifact_type)&&/^[a-f0-9]{32}$/.test(f.id)&&Number.isSafeInteger(f.bytes)&&f.bytes>=1&&f.bytes<=22000;
 const pythonFile=f=>['csv','html','svg'].includes(f.artifact_type)&&/^gc-native-python-[a-f0-9]{32}$/.test(f.id)&&f.bytes<=22000;
 const terminal=f=>['blender_archive','terminal_archive'].includes(f.artifact_type)&&/^[a-f0-9]{32}$/.test(f.id)&&Number.isSafeInteger(f.bytes)&&f.bytes>=22&&f.bytes<=(f.artifact_type==='blender_archive'?2097152:131072);
 const portfolio=f=>((f.artifact_type===undefined&&f.id==='gc-objective-2e6f5d222b6f0a7eb91a7dbb5f8b2a96d81c54d9')||(f.artifact_type==='portfolio_html'&&/^motion-edition-[a-f0-9]{32}$/.test(f.id)&&Number.isSafeInteger(f.bytes)&&f.bytes>=1000&&f.bytes<=6291456))&&f.portfolio_preview==='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+f.id+'/'+f.output_sha256;
 if(rows.some(f=>f.artifact_type!==undefined&&!pythonFile(f)&&!terminal(f)&&!recovered(f)&&!portfolio(f)&&!audioFile(f)&&!mediaFile(f)||f.portfolio_preview!==undefined&&!portfolio(f)))throw Error('files_snapshot_invalid');
 if(intent.latest&&(intent.videos||audioQuery)){
  if(rows.some(f=>!groundedTime(f.finished_at,now)||f.finished_at>data.observed_at))throw Error('files_snapshot_invalid');
  rows.sort((a,b)=>b.finished_at-a.finished_at);
 }
 const shown=rows.slice(0,intent.latest?1:5),reference={kind:'files',observed_at:data.observed_at,focused:intent.preview===true?0:null,items:shown.map(f=>({id:f.id,sha256:f.output_sha256,title:fileText(f.title),...(groundedTime(f.finished_at,now)&&f.finished_at<=data.observed_at?{finished_at:f.finished_at}:{})}))},links=shown.flatMap(f=>{
  if(mediaFile(f))return [{label:'Download '+mediaVideoLabels[f.title],href:'/api/hud/tools/media-file/'+f.id+'/'+f.output_sha256},play(f)];
  if(audioFile(f)){const path=f.id+'/'+f.output_sha256,voice=f.artifact_type==='voice_wav',prefix='/api/hud/tools/'+(voice?'voice':'original-audio'),label=voice?'narration':f.title==='Original background music'?'original background music':'original soundtrack';return [{label:'Download '+label,href:prefix+'-file/'+path},{label:'Play '+label,href:prefix+'-preview/'+path}];}
  if(terminal(f)){if(motion(f))return [{label:ownerFileTitle(f)+' · Download',href:'/api/hud/tools/terminal-package/'+f.id+'/'+f.output_sha256},play(f)];const path=f.id+'/'+f.output_sha256;return [{label:ownerFileTitle(f)+' · Download',href:'/api/hud/tools/terminal-package/'+path},{label:'Open creative preview',href:'/api/hud/tools/terminal-preview/'+path}];}
  if(portfolio(f))return [{label:ownerFileTitle(f)+' · Download',href:f.portfolio_preview+'?download=1'},{label:'Open private portfolio',href:f.portfolio_preview}];
  const href=recovered(f)?'/api/hud/tools/recovered-file/'+f.id+'/'+f.output_sha256:pythonFile(f)?'/api/hud/tools/python-file/'+f.id.slice(17)+'/'+f.output_sha256:'/api/hud/workforce/artifact/'+f.id+'/'+f.output_sha256;
  return [{label:ownerFileTitle(f),href},...(recovered(f)&&f.artifact_type==='recovered_html'?[{label:'Open private preview',href:href.replace('/recovered-file/','/recovered-preview/')}]:pythonFile(f)&&f.artifact_type==='html'?[{label:'Open private preview',href:href.replace('/python-file/','/python-preview/')}]:[])];
 });
 if(intent.videos)return {text:shown.length===1?'Your saved video is ready to play.':'Your saved videos are ready to play.',reference,links:shown.map(play)};
 if(intent.ready)return {text:'Ready to open\n'+shown.map((f,i)=>(i+1)+'. '+ownerFileTitle(f)+' · '+fileText(f.employee)).join('\n')+(rows.length>shown.length||data.next?'\nSee Files → Results for more.':''),reference,links};
 const lines=[intent.exactFile?'Here is the original saved deliverable:':intent.query?'Saved deliverables matching “'+fileText(intent.query,80)+'”:':employee?'Latest saved deliverables from '+employee+':':'Latest saved workforce deliverables:'];
 for(const f of shown)lines.push('• '+ownerFileTitle(f)+' — '+fileText(f.employee)+(audioFile(f)?' · original synthesized audio (no AI call)':terminal(f)?(f.artifact_type==='blender_archive'?' · verified creative archive':' · verified project archive'):portfolio(f)?(f.artifact_type==='portfolio_html'?' · verified playable portfolio':' · private portfolio preview'):recovered(f)?(f.artifact_type==='recovered_html'?' · editable delivery page':' · validated recovered CSV (no AI call)'):pythonFile(f)?' · verified editable file':['passed','failed','not_recorded'].includes(f.human_review)?' · '+({passed:'accepted result',failed:'not accepted',not_recorded:'saved result'})[f.human_review]:'')+'.');
 if(data.next)lines.push('More records are available in Files.');
 if(intent.preview===true){
  const first=shown[0];
  const previewSummary=lines.join('\n');
  // Binary archives and composed HTML have a dedicated authenticated preview.
  // Never decode a ZIP as text or substitute the portfolio source copy.
  if(terminal(first)||portfolio(first)||audioFile(first)||mediaFile(first)||first.artifact_type==='recovered_html'){lines.push('Open the private preview or download the original using the links below.');return {text:lines.join('\n'),links,reference};}
  try{
   if(!Number.isSafeInteger(first.bytes)||first.bytes<1||first.bytes>120000||!crypt?.subtle)throw Error('artifact_preview_unavailable');
   const r=await fetcher(links[0].href,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!r.ok||((pythonFile(first)||recovered(first))?! /^(?:text\/(?:csv|html)|image\/svg\+xml)(?:;|$)/i.test(r.headers.get('Content-Type')||''):!/^text\/plain(?:;|$)/i.test(r.headers.get('Content-Type')||''))||r.headers.get((pythonFile(first)||recovered(first))?'X-ROVOR-Artifact-SHA256':'X-ROVOR-Output-SHA256')!==first.output_sha256)throw Error('artifact_preview_unverified');
   const raw=await r.arrayBuffer();
   if(raw.byteLength!==first.bytes||raw.byteLength>120000)throw Error('artifact_preview_unverified');
   const digest=Array.from(new Uint8Array(await crypt.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
   if(digest!==first.output_sha256)throw Error('artifact_preview_unverified');
   const original=new TextDecoder('utf-8',{fatal:true}).decode(raw),limit=intent.full===true?9000:1200;
   const excerpt=original.slice(0,limit).replace(/[\uD800-\uDBFF]$/,'');
   const complete=intent.full===true&&excerpt.length===original.length;
   if(first.title===handoffs[first.employee]&&Object.hasOwn(handoffs,first.employee)){
    const {prepareHandoff}=await import('./creative-preflight.mjs');
    const report=prepareHandoff(original,first.employee==='Jesse'?'moho':'blender');
    lines.unshift(report.summary,...report.issues.slice(0,4));
    if(report.csv)lines.splice(1,0,'Open a project and choose Animation handoffs to download the checked copy.');
    if(intent.handoff)return {text:lines.join('\n'),brief:lines.slice(0,1+Number(!!report.csv)+Math.min(report.issues.length,4)).join('\n'),links,handoff:report,reference};
   }
   if(pythonFile(first)&&first.artifact_type==='html'&&intent.full!==true)lines.push('Verified original — '+fileText(first.title)+'. Open the private preview to see the page; download the editable source if needed.');
   else {
    lines.push((complete?'Verified original — ':'Verified original excerpt — ')+ownerFileTitle(first)+':\n'+excerpt+(excerpt.length<original.length?'\n[Preview ends; open the original for the full deliverable.]':''));
    // Structured deliverables are files, not chat prose. Keep exact bytes
    // accessible through the link and detailed reading, not in the main reply.
    if(intent.full!==true&&(pythonFile(first)||recovered(first)||ownerFileTitle(first)!==fileText(first.title)||/^[\w_]+(?:,[\w_]+){2,}/.test(original)))return {text:lines.join('\n'),brief:previewSummary+'\nVerified original. Open the saved file to view or download it.',links,reference};
   }
  }catch{if(intent.handoff)return {text:'The saved handoff could not be verified. No file was validated.',unavailable:true,links:[]};
  lines.push('The saved file preview could not be independently verified. No output text was guessed or rerun.');}
 }
 lines.push('Read from the private file index at '+new Date(data.observed_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'.');
 return {text:lines.join('\n'),links,reference};
}

// Re-read exactly the item shown earlier in this conversation, not a new
// "latest" file and not a model request. Digest drift/rejection fails closed.
export async function readReferencedFile(value,get,now,fetcher=fetch){
 const ref=value?.reference,index=value?.index;
 const unavailable=(text)=>({text,links:[],unavailable:true});
 if(ref?.kind!=='files'||!groundedTime(ref.observed_at,now)||!Array.isArray(ref.items)||ref.items.length<1||ref.items.length>5||new Set(ref.items.map(x=>x?.id)).size!==ref.items.length||ref.items.some(x=>!fileId.test(x?.id||'')||!artHash.test(x.sha256||'')||!fileText(x.title)))return unavailable('I could not verify the earlier file list. Please ask for your saved files again.');
 if(index===null)return {text:'Which of the saved files did you mean?\n'+ref.items.map((x,i)=>(i+1)+'. '+ownerFacingTitle(x.title)).join('\n'),reference:ref,links:[]};
 if(!Number.isSafeInteger(index)||index<0||index>=ref.items.length)return {text:'That list had '+ref.items.length+' saved files. Choose a number from 1 to '+ref.items.length+'.',reference:ref,links:[]};
 const exact=ref.items[index],query=exact.id.slice(0,80);
 try{
  const data=await get('/api/hud/workforce/artifacts?q='+encodeURIComponent(query));
  if(data?.source!=='private_d1_artifact_index'||data.query!==query||!groundedRecent(data.observed_at,now,300000)||!Array.isArray(data.items)||data.items.length>24)throw Error('file_reference_unavailable');
  const matches=data.items.filter(x=>x?.id===exact.id&&x.output_sha256===exact.sha256&&x.human_review!=='failed'&&!ownerTechnicalRecord(x));
  if(matches.length!==1)throw Error('file_reference_changed');
  return await groundedFiles({...data,items:matches,next:null},{exactFile:true,preview:true},now,fetcher);
 }catch{return unavailable('I could not confirm that exact original in the current private Files index. I won’t substitute a different file or generate it again.');}
}

// The private typed-task inbox can outlive browser presence. Observe its
// receipt using only same-origin GETs and link the actual canonical job.
export async function verifiedTypedWorkResult(r,id){
 const x=r?.result;
 if(!/^[a-f0-9]{64}$/.test(id||'')||r?.source!=='private_typed_work_request'||r.request_id!==id||r.state!=='queued'||r.job_state!=='needs_review'||r.job_id!=='gc-chat-task-'+id.slice(0,40)||!x||
  typeof x.text!=='string'||!x.text.trim()||x.text.length>12000||! /^[a-f0-9]{64}$/.test(x.output_sha256||'')||
  !['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink'].includes(x.provider)||
  typeof x.actual_model!=='string'||! /^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(x.actual_model)||
  !Number.isSafeInteger(x.tokens_input)||x.tokens_input<1||!Number.isSafeInteger(x.tokens_output)||x.tokens_output<1||x.cost_usd!==0||
  !['not_recorded','passed','failed'].includes(x.human_review))return null;
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x.text))),b=>b.toString(16).padStart(2,'0')).join('');
 return digest===x.output_sha256?x:null;
}
// Share only in-flight GETs in this tab. Never cache a private result or replay a POST.
const receiptReads=new WeakMap();
function readReceipt(fetcher,url){
 let reads=receiptReads.get(fetcher);
 if(!reads){reads=new Map();receiptReads.set(fetcher,reads);}
 if(!reads.has(url)){
  const request=Promise.resolve().then(async()=>{
   const response=await fetcher(url,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw Error('receipt_unavailable');
   return response.json();
  }).finally(()=>reads.delete(url));
  reads.set(url,request);
 }
 return reads.get(url);
}

const progressPaths={
 waiting:'M12 7v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
 creating:'M4 16 16 4l4 4L8 20H4z M13 7l4 4',
 inspecting:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
 review:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5z M9 12l2 2 4-5',
 ready:'M4 12l5 5L20 6',
 attention:'M12 7v6m0 4v.1 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
 recovering:'M4 4v6h6 M4 10a8.5 8.5 0 1 1 1 7'
};
function workProgress(line){
 const doc=line.ownerDocument,ns='http://www.w3.org/2000/svg';
 const makeIcon=(d,width=20)=>{const svg=doc.createElementNS(ns,'svg'),path=doc.createElementNS(ns,'path');for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width,height:width,fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);path.setAttribute('d',d);svg.append(path);svg.style.flex='none';return [svg,path];};
 const [icon,path]=makeIcon(progressPaths.inspecting),label=doc.createElement('span'),heading=doc.createElement('div'),track=doc.createElement('ol');
 heading.style.cssText='display:flex;align-items:center;gap:10px;min-width:0';label.style.cssText='font:650 14px/1.4 system-ui;overflow-wrap:anywhere';heading.append(icon,label);
 line.style.cssText='display:grid;gap:12px;max-width:100%;box-sizing:border-box;padding:15px;border-radius:18px;border:1px solid #a9d5fa35;background:linear-gradient(145deg,#14283a,#101a28);color:#e5effb;font:500 14px/1.45 system-ui;letter-spacing:normal;text-transform:none';
 track.style.cssText='margin:0;padding:0;list-style:none;display:grid;gap:5px;grid-template-columns:repeat(2,minmax(0,1fr))';track.setAttribute('aria-label','Verified assignment stages');track.hidden=true;track.style.display='none';
 const stages=[['Request saved',progressPaths.waiting],['Work underway',progressPaths.creating],['Checking result',progressPaths.review],['Result ready',progressPaths.ready]].map(([name,d])=>{
  const row=doc.createElement('li'),[symbol]=makeIcon(d,18),copy=doc.createElement('span');copy.textContent=name;row.style.cssText='display:flex;align-items:center;gap:8px;font:12px/1.3 system-ui;min-width:0;padding:8px;border:1px solid #bedaf51c;border-radius:10px;color:#8497aa';row.append(symbol,copy);track.append(row);return {row,symbol};
 });
 line.setAttribute('role','status');line.replaceChildren(heading,track);
 let confirmed=-1;
 return (stage,text)=>{
  if(line.dataset.stage===stage&&label.textContent===text)return;
  line.dataset.stage=stage;path.setAttribute('d',progressPaths[stage]||progressPaths.inspecting);label.textContent=text;
  icon.style.color=stage==='ready'?'#82e3c5':stage==='attention'?'#ffd095':'#89caff';
  // Initial connection checking is not evidence of a picked-up assignment.
  const active=stage==='waiting'?0:stage==='creating'?1:stage==='review'?2:stage==='ready'?3:stage==='inspecting'&&!/^Checking saved work/.test(text)?1:-1;
  if(active>=0){confirmed=Math.max(confirmed,active);track.hidden=false;track.style.display='grid';}else if(stage==='attention'){track.hidden=true;track.style.display='none';}
  for(let i=0;i<stages.length;i++){const {row,symbol}=stages[i],done=active===3||i<confirmed;row.dataset.state=done?'complete':i===active?'current':'pending';row.style.color=done?'#aee6da':i===active?'#d8f1ff':'#8497aa';row.style.borderColor=done?'#6cbeaa60':i===active?'#89caff85':'#bedaf51c';row.style.background=i===active?'#22465f':'transparent';symbol.style.color=done?'#82e3c5':i===active?'#8bcfff':'#708494';}
  if(!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
   icon.animate?.([{opacity:.45,transform:'scale(.9)'},{opacity:1,transform:'scale(1)'}],{duration:180});
 };
}

// One timer per mounted receipt. Suspension never spends an attempt. A resumed
// tab checks the original job immediately, even during a long backoff.
function followWork(container,line,visible,read){
 const doc=container.ownerDocument,win=doc.defaultView,show=workProgress(line);
 let timer,busy=false,closed=false,attempts=0,failures=0;
 function close(){
  closed=true;clearTimeout(timer);
  doc.removeEventListener('visibilitychange',wake);win?.removeEventListener('pageshow',wake);win?.removeEventListener('online',wake);
 }
 function wake(){
  if(closed||busy)return;
  clearTimeout(timer);
  if(!container.isConnected)return close();
  if(!visible()){timer=setTimeout(wake,15000);return;}
  busy=true;
  void run();
 }
 async function run(){
  try{
   const terminal=await read(show);
   failures=0;
   if(terminal)return close();
  }catch{
   failures++;
   show('recovering','Can’t confirm progress yet. Checking again automatically.');
  }finally{busy=false;}
  if(!container.isConnected)return close();
  attempts++;
  if(failures>=6||attempts>=42){
   close();
   if(failures)show('attention','Status unavailable. Your original request is saved.');
   const check=doc.createElement('button');
   check.className='rvc-copy';check.type='button';check.textContent='Refresh status';check.style.minHeight='44px';
   check.onclick=()=>{check.remove();followWork(container,line,visible,read);};
   line.after(check);return;
  }
  timer=setTimeout(wake,failures?Math.min(60000,3000*2**Math.min(5,failures-1)):attempts<5?2500:attempts<12?10000:60000);
 }
 doc.addEventListener('visibilitychange',wake);win?.addEventListener('pageshow',wake);win?.addEventListener('online',wake);
 show('inspecting','Checking saved work…');wake();
}

// Only export a whole, rectangular Markdown table. Never execute formulas,
// guess missing cells or silently drop prose around a table.
export function writtenExport(text){
 const lines=text.trim().split(/\r?\n/);
 if(lines.length<3||lines.length>500||lines.some(line=>!/^\s*\|.*\|\s*$/.test(line)||line.includes('\\|')))return null;
 const rows=lines.map(line=>line.trim().slice(1,-1).split('|').map(cell=>cell.trim()));
 const width=rows[0].length;
 if(width<2||width>50||rows.some(row=>row.length!==width)||rows[0].some(cell=>!cell)||
    rows[1].some(cell=>!/^:?-{3,}:?$/.test(cell)))return null;
 rows.splice(1,1);
 if(rows.some(row=>row.some(cell=>/^[=+@\-＝＋＠－]|[\x00-\x1f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/u.test(cell))))return null;
 return rows.map(row=>row.map(cell=>'"'+cell.replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
}

// Structural evidence only. No claim that ordinary prose is complete.
export function incompleteWrittenResult(text){
 let fence=null;
 for(const line of text.split(/\r?\n/)){
  const match=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if(!match)continue;
  if(!fence)fence=match[1];
  else if(match[1][0]===fence[0]&&match[1].length>=fence.length&&!match[2].trim())fence=null;
 }
 return !!fence;
}

function addWrittenResult(container,r,result,render,jobLink){
 const doc=container.ownerDocument,body=doc.createElement('div'),copy=doc.createElement('button'),download=doc.createElement('button');
 body.className='rvc-message-body';body.style.whiteSpace='pre-wrap';body.style.overflowWrap='anywhere';
 body.textContent='Preparing the saved result…';
 const make=(tag,props={})=>Object.assign(doc.createElement(tag),props);
 const display=/^\s*</.test(result.text)?result.text:result.text.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').trim();
 void import('/ask-context.mjs').then(m=>m.renderOwnerReply(body,display,render||((node,text)=>{node.textContent=text;}),make)).catch(()=>{body.textContent='The exact saved result is available to download.';});
 for(const b of [copy,download]){b.className='rvc-copy';b.type='button';b.style.minHeight='44px';}
 copy.textContent='Copy text';
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(result.text);copy.textContent='Copied';}catch{copy.textContent='Copy unavailable';}};
 download.textContent='Download text';
 const save=(content,type,ext)=>{
  const url=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));
  const a=doc.createElement('a');a.href=url;a.download='ROVOR-'+r.employee+'-deliverable.'+ext;
  doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 };
 const details=doc.createElement('details'),summary=doc.createElement('summary'),actions=doc.createElement('div');
 summary.textContent='Result details';summary.style.cssText='cursor:pointer;min-height:44px;line-height:44px';
 details.style.cssText='overflow-wrap:anywhere;color:#adc1d6;font:400 13px/1.55 system-ui';
 details.append(summary,jobLink,doc.createElement('br'),'Saved result verified · $0. Internal review may still be pending.');
 if(display!==result.text){const original=doc.createElement('p');original.textContent=result.text;details.append(original);}
 body.style.marginBlock='14px';
 actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center';
 for(const b of [download,copy])b.style.cssText='min-height:44px;padding:0 16px;margin:0;font:550 14px system-ui;border-radius:14px;border:1px solid #b9dcff26';
 download.style.background='#a6daff';download.style.color='#082339';
 download.onclick=()=>save(result.text,'text/plain','txt');
 const csv=writtenExport(result.text);
 if(csv){
  const sheet=download.cloneNode(false);sheet.textContent='Download CSV';
  sheet.onclick=()=>save(csv,'text/csv','csv');actions.append(sheet);
 }
 actions.append(download,copy);
 container.append(body,actions,details);
}

export function watchTypedWorkReceipt(id,container,statusLine,isVisible,fetcher=fetch,render=null){
 if(!/^[a-f0-9]{64}$/.test(id||''))return;
 let jobLink,assignmentDetails;
 followWork(container,statusLine,isVisible,async show=>{
  const r=await readReceipt(fetcher,'/api/hud/chat/work-request/'+id);
  if(!container.isConnected)return true;
  if(r.source!=='private_typed_work_request'||r.request_id!==id||!['waiting','queued','blocked','expired'].includes(r.state)||
     !['Walter','Mike','Jane','Jesse','Gale','Gus','Saul','Hank'].includes(r.employee))throw Error('work_status_unverified');
  if(r.state==='waiting'){show('waiting','Waiting for '+r.employee+' to pick this up');return false;}
  if(r.state!=='queued'){show('attention',r.state==='blocked'?'Assignment blocked before pickup.':'The work window ended before pickup.');return true;}
  const states={queued:['waiting','waiting to start'],running:['creating','working on your request'],uncertain:['attention','outcome unconfirmed'],needs_review:['inspecting','checking saved text'],succeeded:['ready','assignment completed'],failed:['attention','no confirmed result']};
  if(r.job_id!=='gc-chat-task-'+id.slice(0,40)||!Object.hasOwn(states,r.job_state))throw Error('work_status_unverified');
  const [stage,label]=states[r.job_state];show(stage,r.employee+' · '+label);
  if(!jobLink){
   jobLink=container.ownerDocument.createElement('a');jobLink.className='rvc-copy';jobLink.textContent='View assignment';
   jobLink.href='/#workspace=work';jobLink.dataset.jobId=r.job_id;
   assignmentDetails=container.ownerDocument.createElement('details');const summary=container.ownerDocument.createElement('summary');summary.textContent='Assignment details';assignmentDetails.append(summary,jobLink);container.append(assignmentDetails);
  }
  if(r.job_state!=='needs_review')return ['succeeded','failed'].includes(r.job_state);
  const result=await verifiedTypedWorkResult(r,id);
  if(!container.isConnected)return true;
  if(!result){show('attention','Couldn’t verify the saved text. Download withheld.');return true;}
  if(result.human_review==='failed'){show('attention','This draft did not pass review.');return true;}
  if(incompleteWrittenResult(result.text)){
   show('attention','This draft has an unfinished code block. Check the assignment before using it.');return true;
  }
  if(r.employee==='Mike'&&/(?:^|\n)\s*(?:diff --git |@@ |```(?:js|javascript|ts|typescript|python|css|html|json|bash|sh|sql|diff)\b)/i.test(result.text)){
   show('review','Technical proposal saved. No live change confirmed.');return true;
  }
  show(result.human_review==='passed'?'ready':'review',r.employee+(result.human_review==='passed'?' · verified written result passed review':' · verified written result ready for review'));
  // Retain the original acknowledgement in history, but don't display a
  // stale queued notice above an already verified result.
  const previous=statusLine.previousElementSibling;
  if(previous?.classList.contains('rvc-message-body'))previous.hidden=true;
  addWrittenResult(container,r,result,render,jobLink);assignmentDetails?.remove();return true;
 });
}

// Verify the exact alternate selected by the user-visible Smart plan.
// A redirect does not create a browser-side POST or accept a new route.
export function hostedSmartRedirect(item,r){
 if(r?.state!=='redirected'||r.error!=='chat_rate_limited'||r.requested_model!==item.model||item.rerouted_from||
  !item.smart_alternate||r.alternate_model!==item.smart_alternate||r.alternate_model===item.model||
  !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(r.alternate_job_id||'')||r.alternate_job_id===item.receipt)return null;
 return {receipt:r.alternate_job_id,model:r.alternate_model,rerouted_from:item.model,rerouted_receipt:item.receipt,smart_alternate:null,
  content:'Smart switched to the preselected free alternative after a confirmed rate limit.'};
}
export async function acknowledgePrivateReply(item,hash,fetcher=fetch){
 if(item.resume_reply!==true||! /^[a-f0-9-]{36}$/i.test(item.receipt||'')||! /^[a-f0-9]{64}$/.test(hash||''))return;
 try{await fetcher('/api/hud/chat/ack/'+encodeURIComponent(item.receipt),{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json'},body:JSON.stringify({output_sha256:hash})});}catch{}
}

// The historical chat answer is immutable; the current card gets a separate
// verified read of the same authorized private endpoint, never a model call.
export function continuityReading(d,at){
  const numeric=['observed_minutes','tracked_ms','largest_worker_gap_ms','scheduler_checks','largest_scheduler_gap_ms','free_receipts','independent_approvals','independent_revisions','running','queued','uncertain'];
  if(d?.source!=='private_worker_continuity'||d.mac_required!==false||!groundedRecent(d.observed_at,at)||!numeric.every(k=>Number.isSafeInteger(d[k])&&d[k]>=0)||typeof d.worker_online!=='boolean'||typeof d.verified_24h_contact!=='boolean'||typeof d.enabled!=='boolean')
    throw Error('continuity_unverified');
  const duration=ms=>ms<3600000?Math.floor(ms/60000)+' min':(Math.floor(ms/3600000))+' hr '+Math.floor(ms%3600000/60000)+' min';
  const opening=d.enabled?(d.worker_online?'Walter’s cloud worker is responding.':'The worker’s latest contact is stale.'):'The workforce is paused.';
  const proof=d.verified_24h_contact?'The past 24 hours have continuous cloud-contact and scheduler evidence.':'The 24-hour continuity check is not yet fully verified ('+duration(d.tracked_ms)+' tracked).';
  const gap=(d.largest_worker_gap_ms>180000?' Worker contact gap: '+duration(d.largest_worker_gap_ms)+'.':'')+(d.largest_scheduler_gap_ms>600000?' Scheduler gap: '+duration(d.largest_scheduler_gap_ms)+'.':'');
  const timeValid=value=>Number.isSafeInteger(value)&&value>0&&value<=d.observed_at&&d.observed_at-value<=d.tracked_ms;
  const recency=value=>d.observed_at-value<60000?'less than a minute ago':duration(d.observed_at-value)+' ago';
  const lastApproval=timeValid(d.last_independent_approval_at)?' Most recent independent approval: '+recency(d.last_independent_approval_at)+'.':'';
  const lastReceipt=timeValid(d.last_free_receipt_at)?' Most recent free model result: '+recency(d.last_free_receipt_at)+'.':'';

  let work=d.independent_approvals?'Walter recorded '+d.independent_approvals+' independent approval'+(d.independent_approvals===1?'':'s')+'.'+lastApproval:'No independently approved work is recorded in this observation window yet.'+lastReceipt;
  if(Number.isSafeInteger(d.largest_free_result_gap_ms)&&d.largest_free_result_gap_ms>=0&&d.largest_free_result_gap_ms<=d.tracked_ms){
   work+=' '+d.free_receipts+' saved free-model result'+(d.free_receipts===1?'':'s')+' in this window. Longest interval without a saved model result: '+duration(d.largest_free_result_gap_ms)+'.';
   if(d.independent_approvals&&lastReceipt)work+=lastReceipt;
  }
  if(Number.isSafeInteger(d.verified_source_deployments)&&d.verified_source_deployments>=0&&
     (d.verified_source_deployments?timeValid(d.last_source_deployed_at):d.last_source_deployed_at===null)){
   work+=' '+d.verified_source_deployments+' employee source improvement'+(d.verified_source_deployments===1?'':'s')+' verified deployed.'+
    (d.verified_source_deployments?' Most recent release: '+recency(d.last_source_deployed_at)+'.':'');
   if(Number.isSafeInteger(d.largest_source_deployment_gap_ms)&&d.largest_source_deployment_gap_ms>=0&&d.largest_source_deployment_gap_ms<=d.tracked_ms)work+=' Longest interval without a verified employee source release: '+duration(d.largest_source_deployment_gap_ms)+'.';
  }
  const stateParts=[];
  if (d.running) {
    stateParts.push(d.running+' assignment'+(d.running===1?' is':'s are')+' running.');
  }
  if (d.queued) {
    stateParts.push(d.queued+' assignment'+(d.queued===1?' is':'s are')+' queued.');
  }
  if (d.uncertain) {
    stateParts.push(d.uncertain===1?'An earlier assignment is still being reconciled; no new result is confirmed.':d.uncertain+' earlier assignments are still being reconciled; no new result is confirmed.');
  }
  if (!stateParts.length) {
    stateParts.push('No assignment is confirmed running.');
  }
  const state=stateParts.join(' ');
  const note='The Mac is not required. Contact alone does not prove productive work. A gap between saved results is not necessarily idle time.';
  return {observedAt:d.observed_at,opening,proof:proof+gap,work,state,note,
    text:[opening,proof+gap,work,state,note].join(' ')};
}
export function mountContinuityStatus(message,stored,visible=()=>true,fetcher=fetch,clock=()=>Date.now()){
 const doc=message?.ownerDocument;
 if(!doc||!message.isConnected||!stored?.isConnected||message.querySelector('.rvc-continuity-live'))return;
 const make=(tag,text='')=>{const n=doc.createElement(tag);n.textContent=text;return n;};
 const card=make('section'),header=make('strong','Current Walter status'),line=make('div','Checking current cloud evidence…'),checked=make('small'),check=make('button','Refresh status');
 card.className='rvc-continuity-live ask-step';card.setAttribute('role','group');card.setAttribute('aria-label','Current Walter status');
 card.style.cssText='display:grid!important;grid-template-columns:minmax(0,1fr);gap:8px;align-items:stretch;width:100%;box-sizing:border-box;min-width:0;font:14px/1.5 system-ui';
 header.style.cssText='font-size:15px;letter-spacing:normal';line.style.cssText='margin:0;white-space:normal;overflow-wrap:anywhere;color:inherit';line.setAttribute('role','status');
 checked.style.cssText='color:#b8ccde;font-size:12px';check.type='button';check.className='rvc-copy';check.style.minHeight='44px';
 card.append(header,line,checked,check);message.insertBefore(card,stored);stored.open=false;
 let busy=false,lastAttempt=0;
 const active=()=>message.isConnected&&!doc.hidden&&visible();
 const read=async()=>{
  if(busy||!active())return;busy=true;lastAttempt=clock();check.disabled=true;
  line.textContent='Checking current cloud evidence…';checked.textContent='';
  try{
   const response=await fetcher('/api/hud/workforce/continuity',{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw Error('continuity_unverified');
   const result=continuityReading(await response.json(),clock());
   if(!active())return;
   // It remains a timestamped observation, rather than live-animation claims.
   line.replaceChildren();
   for(const [label,detail] of [['Cloud worker',result.opening],['24-hour verification',result.proof],['Confirmed work',result.work],['Assignments',result.state]]){
    const row=make('div');row.style.cssText='display:grid;gap:2px;padding:5px 0';
    const name=make('strong',label),text=make('span',detail);name.style.cssText='font-size:12px;color:#a4bfd7';text.style.cssText='font-size:14px';row.append(name,text);line.append(row);
   }
   const note=make('small',result.note);note.style.cssText='display:block;margin-top:5px;color:#b8ccde';line.append(note);
   checked.textContent='Checked '+new Date(result.observedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})+' · no model call';
  }catch{if(active()){line.textContent='Current status could not be verified. The earlier reading is preserved below.';checked.textContent='';}}
  finally{busy=false;check.disabled=false;}
 };
 // The existing chat-level open/focus handlers dispatch this only to the
 // current card. Avoid accumulating document listeners on restored threads.
 card.addEventListener('rovor-continuity-open',()=>{if(active()&&(!lastAttempt||clock()-lastAttempt>=60000))void read();});
 check.onclick=()=>void read();
 void read();return {refresh:read,card};
}

export async function readGroundedWorkspace(intent,fetcher=fetch,now=null,providers=defaultProviderNames,recoverCatalog=null){
    const suppliedNow=now;now=now??Date.now();
    if(intent.kind==='device-media'){
      // Never query cloud files or send a model request for a private device edit.
      try{
        const {latestDeviceChatMedia}=await import('./studio-image.mjs');
        const media=await latestDeviceChatMedia(intent.mediaType);
        if(media)return {text:'Here is your latest verified '+(intent.mediaType==='video'?'edited video':'edited image')+' on this device. Nothing was uploaded.',local_media:media,links:[],unavailable:false};
      }catch{}
      return {text:'No matching saved edit could be verified on this device. Cloud files are separate.',links:[],unavailable:true};
    }
    const get=async(path,timeout=8000)=>{
      const r=await fetcher(path,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(timeout)});
      if(!r.ok)throw Object.assign(Error('private_read_unavailable'),{status:r.status});
      return r.json();
    };
    // The actual private status request can finish after a transient HUD
    // reconnect exceeds the ordinary read timeout. Bound this one same-origin
    // GET to 20 seconds total; recover only a confirmed transient read error.
    // Never retry authorization or malformed responses and never call a model.
    const getWorkforce=async()=>{
      const path='/api/hud/workforce/status',deadline=performance.now()+20000;
      try{return await get(path,20000);}
      catch(error){
        const remaining=Math.floor(deadline-performance.now());
        if(remaining<1000||!([502,503,504].includes(error?.status)||['TypeError','TimeoutError','AbortError'].includes(error?.name)))throw error;
        return get(path,remaining);
      }
    };
    if(intent.kind==='previous-reply')return previousPrivateReply(intent.previous,get,suppliedNow??Date.now());
    const catalog=async()=>{const c=await get('/api/hud/chat/models').catch(()=>null),at=suppliedNow??Date.now();return recoverCatalog&&!groundedLiveCatalog(c,at,providers)?await recoverCatalog().catch(()=>null)||c:c;};
    const overview=intent.kind==='overview',decisions=overview&&intent.decisions===true;
    const kinds=overview?(decisions?['workforce','projects']:['workforce','projects','providers','ready-file']):[intent.kind];
    const results=await Promise.all(kinds.map(async kind=>{
      try{
        if(kind==='files'&&intent.serviceCatalog===true){
          const id='a8c81b20-2dd6-4cf6-a839-881339d22901',d=await get('/api/hud/projects?id='+id),p=d?.project,c=d?.service_catalog,at=suppliedNow??Date.now(),hash=/^[a-f0-9]{64}$/;
          const valid=d?.source==='private_d1_project_library'&&Number.isSafeInteger(d.observed_at)&&d.observed_at>0&&d.observed_at<=at+60000&&at-d.observed_at<=300000&&p?.id===id&&p.stage==='active'&&Number.isSafeInteger(p.revision)&&p.revision>0&&c?.revision===p.revision&&c.source_count===4&&hash.test(c.sha256||'')&&c.id==='service-catalog-v1-'+c.sha256.slice(0,32)&&Number.isSafeInteger(c.bytes)&&c.bytes>=1000&&c.bytes<=40000&&c.href==='/api/hud/projects/website-preview/'+id+'/'+c.id+'/'+c.sha256&&Array.isArray(c.source_refs)&&c.source_refs.length===4&&c.source_refs.every((r,i)=>r?.key===['branding','advertising','experience','renovation'][i]&&hash.test(r.sha256||''));
          if(!valid)return {text:'The combined service catalog is not yet verified.',unavailable:true};
          return {text:'Here is your service catalog: four independently reviewed service pages in one private presentation. Open it or download the editable HTML. Nothing was published.',links:[{label:'Open service catalog',href:c.href},{label:'Download editable service catalog',href:c.href+'?download=1'}]};
        }
        if(kind==='files'&&intent.mediaWorkbook===true){
          const d=await get('/api/hud/projects?id=1cefd927-4346-4b7e-8fe0-0c84b77a51a1'),link=clientMediaWorkbookLink(d,suppliedNow??Date.now());
          if(!link)return {text:'The combined media handoff workbook is not yet verified.',unavailable:true};
          return {text:'Your editable Excel workbook combines the asset manifest, export checks, media handoff, change control and rights evidence. Actual client media and approvals remain unverified.',links:[link]};
        }
        if(kind==='website-preview'){
          const id='a8c81b20-2dd6-4cf6-a839-881339d22901';
          const d=await get('/api/hud/projects?id='+id),v=d?.website_preview;
          if(d?.source!=='private_d1_project_library'||d.project?.id!==id||!['gc-biz-client-website-copy-v1','gc-biz-client-website-copy-schema-v1'].includes(v?.job_id)||!/^[a-f0-9]{64}$/.test(v.sha256||'')||v.href!=='/api/hud/projects/website-preview/'+id+'/'+v.job_id+'/'+v.sha256)return {text:'The employee-built private website preview is not yet verified. Its project work continues automatically.',unavailable:true};
          return {text:'The website draft is built from Jane’s exact saved employee result. It is private, editable at the source, and has not been published.',links:[{label:'Open website preview',href:v.href}]};
        }
        if(kind==='continuity'){
          const d=await get('/api/hud/workforce/continuity'),at=suppliedNow??Date.now();
          return {text:continuityReading(d,at).text};
        }
        if(kind==='workforce'||kind==='projects'){
          const data=await (kind==='workforce'?getWorkforce():get('/api/hud/projects'));
          return kind==='workforce'?groundedWork(data,intent,suppliedNow??Date.now(),true):groundedProjects(data,suppliedNow??Date.now(),true);
        }
        if(kind==='providers'){
          const [d,u,c]=await Promise.all([get('/api/hud/omniroute/route-admission').catch(()=>null),overview?null:get('/api/hud/omniroute/hosted-usage?view=summary').catch(()=>null),catalog()]);
          return groundedProviders(d,u,suppliedNow??Date.now(),c,providers,{provider:intent.provider,overview:intent.kind==='overview'});
        }
        if(kind==='capacity'){
          if(intent.refreshStatus===true){
            const u=await get('/api/hud/omniroute/hosted-usage?view=summary').catch(()=>null);
            const at=suppliedNow??Date.now(),text=quotaAtlas.hostedRefreshSummary(u,at),m=quotaAtlas.deriveHostedAtlas(u,at);
            return {text:(text||'Automatic VPS refresh timing is unavailable.')+(m.observedAt?' Latest saved usage: '+new Date(m.observedAt).toLocaleString()+(m.fresh?' (current).':' (dated).'):' No saved usage reading confirmed.'),unavailable:!text,links:[{label:'Provider usage and limits',href:'/usage?view=cloud'}]};
          }
          const [u,d,a]=await Promise.all([get('/api/hud/omniroute/hosted-usage?view=summary').catch(()=>null),get('/api/hud/provider-catalogs').catch(()=>null),get('/api/hud/omniroute/route-admission').catch(()=>null)]);
          // A saved reading may have been refreshed while these GETs ran.
          // Validate against completion time, not the earlier request start.
          return groundedCapacity(u,d,intent,suppliedNow??Date.now(),undefined,a);
        }
        if(kind==='ready-file')return await groundedFiles(await get('/api/hud/workforce/artifacts?view=ready'),{ready:true,latest:true},suppliedNow??Date.now(),fetcher);
        if(kind==='files'){if(intent.file_reference)return await readReferencedFile(intent.file_reference,get,suppliedNow??Date.now(),fetcher);const query=intent.employee||intent.query;
          const params=[query?'q='+encodeURIComponent(query):'',intent.videos||intent.ready?'view=ready':''].filter(Boolean);
          const data=await get('/api/hud/workforce/artifacts'+(params.length?'?'+params.join('&'):''));
          return await groundedFiles(data,intent,now,fetcher);}
        if(kind==='github'){const data=await get('/api/hud/workforce/repo-catchup');return groundedGithub(data,now);}
        if(kind==='artwork'){const data=await get('/api/hud/tools/artwork');return groundedArtwork(data,intent,suppliedNow??Date.now());}
      }catch{}
      return {text:'I could not verify the current '+kind+' reading. I will not guess or send it to a model.',unavailable:true};
    }));
    if(intent.kind==='files'&&intent.handoff===true)return results[0];
    const ready=overview&&!decisions&&results[3]?.reference?.items?.length===1&&results[3]?.links?.length?results[3]:null;
    const text=results.filter((r,i)=>i!==3||ready).map(r=>r.text).join('\n\n');
    const project=overview?results[1]:null;
    const ownerWork=results[0].ownerBrief||results[0].brief||results[0].text;
    const ownerLead=ready?'Ready to open: '+ownerFacingTitle(ready.reference.items[0].title,'Saved deliverable')+'.\n'+(results[0].ownerBrief?ownerWork.split('\n').slice(1).join('\n'):ownerWork):ownerWork;
    const availability=overview&&!decisions&&/^(?:\d+) providers? available for chat(?:; \d+ additional for employee work)?\./i.test(results[2]?.brief||'')?results[2].brief:null;
    const brief=overview&&!decisions?
      [ownerLead,project.ownerFocus||(project.unavailable?project.text:null),availability].filter(Boolean).join('\n'):
      overview?[results[0].brief||results[0].text,project.focusLine||project.brief||project.text].filter(Boolean).join('\n'):
      results.map(r=>r.brief||r.text).join('\n');
    if(project?.focusLine)project.links=[{label:'Projects',href:'/#workspace=projects'}];
    const links=ready?[...ready.links,...results.slice(1,3).flatMap(r=>r.links||[])]:results.flatMap((r,i)=>i===3?[]:r.links||[]);
    if(overview&&!decisions&&!links.some(l=>l.href==='/#workspace=files'))links.push({label:'Files',href:'/#workspace=files'});
    return {text,...(brief!==text?{brief}:{}),...((ready?.reference||results[0].reference)?{reference:ready?.reference||results[0].reference}:{}),links,
      unavailable:results.every(r=>r.unavailable===true)};
  }


// Normalize confirmed intake and recovered receipts through the same gate.
const projectUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const projectId=async(prefix,plan)=>{
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([prefix,plan.title,plan.objective])))).slice(0,16);
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const x=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 return x.slice(0,8)+'-'+x.slice(8,12)+'-'+x.slice(12,16)+'-'+x.slice(16,20)+'-'+x.slice(20);
};
async function projectRead(path,fetcher){
 const r=await fetcher(path,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('project_unavailable');const d=await r.json();
 if(d?.source!=='private_d1_project_library')throw Error('project_unavailable');return d;
}
export async function createPrivateProject(plan,fetcher=fetch){
 const links=[{href:'/#workspace=projects',label:'Projects'}],fail=()=>({text:'The project save could not be confirmed. Your exact request can be retried without creating a duplicate. No model or task was sent.',links,unavailable:true});
 if(typeof plan?.title!=='string'||!plan.title.trim()||plan.title.length>120||typeof plan.objective!=='string'||!plan.objective.trim()||plan.objective.length>1200)return fail();
 try{
  const id=await projectId('private_project_v1',plan),request_id=await projectId('private_project_request_v1',plan);
  const body={id,request_id,base_revision:0,title:plan.title,objective:plan.objective,next_action:'',priority:'normal',stage:'draft',milestones:[],artifact:null};
  // Stable request and project IDs preserve idempotence after reload or
  // interrupted acknowledgement. Do not replay an uncertain POST; read
  // the exact saved project to establish whether it exists.
  let accepted=false;try{
   const response=await fetcher('/api/hud/projects',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   if(response.ok){const r=await response.json();accepted=r?.source==='private_d1_project_library'&&r.project?.id===id&&r.project.revision===1;}
  }catch{}
  const d=await projectRead('/api/hud/projects?id='+encodeURIComponent(id),fetcher);
  if(d.project?.id!==id||!Number.isSafeInteger(d.project.revision)||d.project.revision<1||typeof d.project.title!=='string'||(!accepted&&d.project.revision===1&&(d.project.title!==plan.title||d.project.objective!==plan.objective)))return fail();
  return {text:'Private project saved: '+d.project.title+'. Revision '+d.project.revision+'. You can assign a public-safe task to this project in chat. No model or task was sent by creating it.',links,unavailable:false};
 }catch{return fail();}
}
export async function findPrivateProject(title,fetcher=fetch){
 const d=await projectRead('/api/hud/projects',fetcher);
 if(!Array.isArray(d.items)||d.items.length>100)throw Error('project_unavailable');
 const matches=d.items.filter(p=>typeof p?.title==='string'&&p.title.trim().toLowerCase()===title.trim().toLowerCase()&&p.stage!=='closed');
 if(matches.length!==1||!projectUuid.test(matches[0].id||'')||!Number.isSafeInteger(matches[0].revision)||matches[0].revision<1)throw Error('project_unavailable');
 return {id:matches[0].id,revision:matches[0].revision};
}
const SOURCE_PATCH_AUTHORS=new Set(['Mike','Jane','Jesse','Gale','Gus','Saul','Hank']);
const sourceWriteReceiptValid=r=>r?.github_written===false||
 (r?.github_written===true&&r.draft_exists===true&&r.patch_state==='opened'&&Number.isSafeInteger(r.pr_number)&&r.pr_number>0&&
  (r.worktree_state==='complete'&&r.state==='queued'||
   r.worktree_state===undefined&&/^gc-patch-src-[a-f0-9]{40}$/.test(r.job_id||'')&&r.route_policy==='hosted_verified_free'&&typeof r.main_applied==='boolean'&&typeof r.deployment_verified==='boolean'&&
   (r.state==='queued'&&(!r.deployment_verified||r.main_applied&&r.release_state==='merged')||
    r.state==='blocked'&&r.release_state==='failed'&&!r.main_applied&&!r.deployment_verified)));
export function workSubmissionReceipt(r,source){
 if(!r)return null;
 if(source&&r.source==='private_hud_source_batch'){
  if(!Array.isArray(r.receipts)||r.receipts.length<2||r.receipts.length>3)return null;
  const rows=r.receipts.map(x=>x?.source==='private_hud_source_batch'?null:workSubmissionReceipt(x,true));
  if(rows.some(x=>!x?.source_request)||new Set(rows.map(x=>x.source_request)).size!==rows.length)return null;
  const authors=new Set(r.receipts.map(x=>x.employee));
  return {content:'Saved '+rows.length+' HUD changes for '+(authors.size===1?[...authors][0]:'the workforce')+'.',outcome:'work_notice',source_requests:rows.map(x=>x.source_request)};
 }
 const out=(content,job=null,request=null)=>({content,outcome:job?'work_queued':'work_notice',...(job?{work_id:job}:{}),...(request?{[source?'source_request':'typed_request']:request}:{})});
 const request=/^[a-f0-9]{64}$/.test(r.request_id||'')?r.request_id:null;
 if(source){
  if(!SOURCE_PATCH_AUTHORS.has(r.employee)||r.deliverable!=='source_patch'||!request||!sourceWriteReceiptValid(r))return null;
  if(r.state==='queued'&&/^gc-(?:patch-src|native-src)-[a-f0-9]{40}$/.test(r.job_id||'')){
   const draft=r.draft_exists===true&&r.patch_state==='opened'&&Number.isSafeInteger(r.pr_number)&&r.pr_number>0;
   return out(draft?(sourceStatusReceipt(r,request)?.live?'This exact change is already deployed. Open the updated HUD.':'This request already has a saved change. The workforce will handle publication and report its status.'):r.reused_existing_request===true?'This exact request is already assigned. Follow the same cloud work here; no duplicate task was created.':r.employee==='Mike'?'Assigned to Mike. He’ll handle the code change.':'Assigned to '+r.employee+'. The workforce will handle the scoped source change.',r.job_id,request);
  }
  if(r.state==='waiting'&&r.job_id===null)return out(r.reused_existing_request===true?'This identical request is already waiting in the cloud queue. Follow its progress here.':'Your instruction is saved in the cloud. The right employee will be assigned automatically.',null,request);
  if(['blocked','expired'].includes(r.state)&&(r.job_id===null||/^gc-(?:patch-src|native-src)-[a-f0-9]{40}$/.test(r.job_id||''))){
   if(r.state==='blocked'&&r.error_code==='hud_repair_target_unclear')return {...out('Which part of the HUD should change? I have your original request.',null,request),source_clarification:true};
   return out(r.error_code==='matching_source_already_attempted'?'That exact edit was already attempted. I won’t repeat it.':'I saved your request, but couldn’t start the edit. No change was made.',null,request);
  }
  return null;
 }
 if(!['Walter','Mike','Jane','Jesse','Gale','Gus','Saul','Hank'].includes(r.employee)||r.execution_started!==false)return null;
 if(request&&r.source==='private_typed_work_request'&&r.deliverable==='written_work'&&['waiting','blocked','expired'].includes(r.state)&&r.job_id===null)
  return out(r.state==='waiting'?'Your task is saved for '+r.employee+'. The VPS workforce will pick it up automatically when capacity opens'+(r.project_link&&!r.project_link.linked?' and link it to your private project':'')+'. You can leave the HUD.':r.error_code==='project_revision_closed_or_link_capacity'?'The project changed, closed or reached its assignment limit before execution. No inference was sent.':'This saved assignment ended before execution.',null,request);
 if(!/^gc-chat-task-[a-f0-9]{40}$/.test(r.job_id||'')||(!r.duplicate&&(r.state!=='queued'||r.deliverable!=='written_work')))return null;
 return out(r.duplicate?'This assignment already exists. Follow its recorded result below.':'Assigned to '+r.employee+(r.project_link?.linked===true&&projectUuid.test(r.project_link.id||'')?' and linked to the private project.':'.'),r.job_id,request);
}
export function watchUnconfirmedWork(lookup,container,line,visible,confirmed,fetcher=fetch){
 let attempts=0;
 const read=async()=>{
  if(!container.isConnected)return;
  if(!visible()){setTimeout(read,5000);return;}
  if(!Number.isSafeInteger(lookup?.submitted_at)||Date.now()-lookup.submitted_at>86400000){line.textContent='Original assignment receipt not confirmed within 24 hours. No repeat was sent.';return;}
  try{
   const r=await fetcher('/api/hud/chat/work-lookup',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json'},body:JSON.stringify(lookup)});
   if(r.ok){
    const result=workSubmissionReceipt(await r.json(),lookup.confirm==='assign_public_hud_source_v1');
    if(result&&container.isConnected){confirmed(result);return;}
   }
  }catch{}
  line.textContent='Checking the original assignment receipt · no duplicate submission';
  if(container.isConnected){
    if(++attempts<16)setTimeout(read,attempts<4?3000:30000);
    else line.textContent='Receipt still unconfirmed. Reopen this chat to check again. No duplicate sent.';
  }
 };
 // The caller appends the fragment before this first deferred read.
 setTimeout(read,500);
}

export function sourceStatusReceipt(r,id){
    if(!/^[a-f0-9]{64}$/.test(id||'')||r?.request_id!==id||!SOURCE_PATCH_AUTHORS.has(r.employee)||r.deliverable!=='source_patch'||!sourceWriteReceiptValid(r)||
      !['queued','waiting','blocked','expired'].includes(r.state))return null;
    const job=/^gc-(?:patch-src|native-src)-[a-f0-9]{40}$/.test(r.job_id||'')?r.job_id:null;
    if(r.state==='queued'&&!job)return null;
    const pr=r.draft_exists===true&&r.patch_state==='opened'&&Number.isSafeInteger(r.pr_number)&&r.pr_number>0?r.pr_number:null;
    const live=r.state==='queued'&&r.deployment_verified===true&&(r.release_state==='merged'||r.main_applied===true);
    let text,terminal=false;
    if(live){text=(r.deployment_target==='public_website'?'Website':'HUD')+' change deployed · production verified';terminal=true;}
    else if(r.state==='blocked'||r.state==='expired'){
      text=r.error_code==='matching_source_already_attempted'?'An identical pinned source attempt already exists; no duplicate was started.':r.state==='blocked'&&r.error_code==='source_pr_closed_unmerged'?'The proposed change was closed without being deployed.':r.state==='blocked'&&r.error_code==='source_pr_protected_ci_failed'?'The proposed change failed its required checks and was not deployed. Other work can continue.':r.state==='blocked'&&['source_proposal_invalid','source_review_preflight_failed','worker_attempt_failed','review_attempt_failed','independent_review_escalated'].includes(r.error_code)?'The preserved attempts did not yield a publishable change.':'The saved request is blocked or its work authorization expired.';terminal=true;
    }else if(r.state==='waiting')text=r.error_code?'Corrective attempt waiting · previous result preserved':'Saved in cloud queue · starts when source lane is free';
    else if(r.release_state==='merged'||r.main_applied===true)text='Merged · waiting for production verification';
    else if(r.patch_state==='opened')text='GitHub change saved · release not yet verified';
    else if(r.job_state==='failed'||r.job_state==='cancelled')text='Source attempt '+r.job_state+' · no confirmed change';
    else if(r.job_state==='uncertain')text='Source attempt outcome uncertain · no blind retry';
    else if(job?.startsWith('gc-native-src-')&&r.job_state==='running')text='Mike is requesting the authorized repository source';
    else if(job?.startsWith('gc-native-src-')&&r.job_state==='needs_review')text='Native source request recorded · continuing to the edit';
    else if(job?.startsWith('gc-native-src-'))text='Assigned to Mike · native repository read queued';
    else if(r.job_state==='running')text=r.employee+' is editing the pinned source';
    else if(r.job_state==='needs_review')text='Source proposal saved · independent review/release';
    else if(r.job_state==='succeeded')text='Source task finished · release not verified';
    else text='Assigned to '+r.employee+' · exact source pinned';
    return {text,job:r.state==='waiting'?null:job,pr,live,terminal};
  }

// All-or-none same-origin read of existing exact source receipts.
export async function readSourceStatuses(ids,fetcher=fetch){
 if(!Array.isArray(ids)||ids.length<1||ids.length>3||new Set(ids).size!==ids.length||!ids.every(id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id)))throw Error('request_status_unavailable');
 const rows=await Promise.all(ids.map(async id=>{
  const response=await fetcher('/api/hud/chat/source-request/'+id,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
  return response.ok?sourceStatusReceipt(await response.json(),id):null;
 }));
 if(rows.some(r=>!r))throw Error('request_status_unavailable');
 const links=[];
 if(rows.some(r=>r.job))links.push({label:'Workforce',href:'/#workspace=work'});
 if(rows.some(r=>r.live))links.push({label:'Open updated HUD',href:'/#workspace=overview'});
 return {text:rows.map((r,i)=>(ids.length>1?'Change '+(i+1)+': ':'')+r.text+'. '+(r.live?'This verifies publication, not just a proposed patch.':'No confirmed live change yet.')).join('\n'),links};
}
export function watchSourceRequest(id,container,statusLine,visible,job=null,prefix=''){
 if(!/^[a-f0-9]{64}$/.test(id||''))return;
 let jobLink=null;
 const link=(label,href)=>{const a=container.ownerDocument.createElement('a');a.className='rvc-copy';a.textContent=label;a.href=href;container.append(a);return a;};
 followWork(container,statusLine,visible,async show=>{
  const r=await readReceipt(fetch,'/api/hud/chat/source-request/'+id);
  if(!container.isConnected)return true;
  const evidence=sourceStatusReceipt(r,id);
  if(!evidence)throw Error('request_status_unavailable');
  const stage=evidence.live?'ready':evidence.terminal?'attention':r.state==='waiting'?(r.error_code?'recovering':'waiting'):
   r.release_state==='merged'||r.main_applied===true||r.patch_state==='opened'?'review':
   ['failed','uncertain','cancelled'].includes(r.job_state)?'attention':
   r.job_state==='running'?(evidence.job?.startsWith('gc-native-src-')?'inspecting':'creating'):
   ['needs_review','succeeded'].includes(r.job_state)?'review':'waiting';
  show(stage,prefix+evidence.text);
  if(evidence.job){if(!jobLink){const details=container.ownerDocument.createElement('details'),summary=container.ownerDocument.createElement('summary');summary.textContent='Assignment details';jobLink=link('View assignment','/#workspace=work');details.append(summary,jobLink);container.append(details);}jobLink.dataset.jobId=evidence.job;}
  else if(jobLink){jobLink.remove();jobLink=null;}
  if(evidence.live)link('Open updated HUD','/#workspace=overview');
  return evidence.terminal;
 });
}

// Fixed public terminal commands are local workspace actions, not model
// messages. Only exact operation IDs reach GitHub; links come from verified
// native D1 receipts and are revalidated before being rendered.
const terminalId=/^[a-f0-9]{32}$/;
const terminalName=op=>op==='website_starter_kit'?'Website starter kit':op==='brand_asset_kit'?'ROVOR brand asset kit':op==='brand_motion_clip'?'ROVOR silent logo animation':op==='brand_raster_kit'?'ROVOR logo PNG and icon kit':op==='blender_studio_scene'?'Blender studio scene and rendered preview':null;
function terminalReceipt(r){
 const preset=r?.operation==='blender_studio_scene'?({character:'Original 3D character · Blender and GLB',product_pedestal:'Blender product pedestal scene',editorial_tunnel:'Blender editorial tunnel scene',product_motion:'Original Blender product motion clip',product_motion_portrait:'Portrait Blender product motion clip'})[r.profile]:null;
 if(r?.profile&&!preset)throw Error('terminal_profile_invalid');
 const name=preset||terminalName(r?.operation),base='https://github.com/TeamRovor/rovor-video-engine/actions/runs/';
 const employee=r?.source==='github_employee_terminal';
 if((!employee&&r?.source!=='github_public_terminal')||!name||!terminalId.test(r.task_id||'')||(!employee&&r.inference_used!==false)||r.external_publication!==false||
  !['dispatching','submitted','running','uncertain','complete','failed','expired'].includes(r.state))throw Error('terminal_receipt_invalid');
 if(employee&&(!(['Mike','Gus','Hank','Saul','Walter'].includes(r.employee)||r.employee==='Gale'&&r.operation==='blender_studio_scene')||r.job_id!=='gc-native-terminal-'+r.task_id||typeof r.inference_used!=='boolean'||r.inference_used&&(r.provider!=='groq'||r.cost_usd!==0||!Number.isSafeInteger(r.tokens_input)||r.tokens_input<1||!Number.isSafeInteger(r.tokens_output)||r.tokens_output<1||!/^[a-f0-9]{64}$/.test(r.tool_call_sha256||''))||r.state==='complete'&&(!r.inference_used||!r.archive_url)))throw Error('terminal_employee_receipt_invalid');
 const links=[],run=typeof r.run_url==='string'&&r.run_url.startsWith(base)&&/^[1-9][0-9]*$/.test(r.run_url.slice(base.length))?r.run_url:null;
 if(run)links.push({label:'Open terminal run',href:run});
 if(r.state==='complete'){
  const archived=r.archive_url==='/api/hud/tools/terminal-file/'+r.task_id+'/'+r.artifact_sha256;
  const remote=run&&typeof r.artifact_url==='string'&&r.artifact_url.startsWith(run+'/artifacts/')&&/^[1-9][0-9]*$/.test(r.artifact_url.slice(run.length+11));
  if((!archived&&!remote)||!/^[a-f0-9]{64}$/.test(r.artifact_sha256||'')||! /^[a-f0-9]{40}$/.test(r.source_commit||''))throw Error('terminal_artifact_invalid');
  links.unshift({label:'Download deliverable',href:archived?r.archive_url.replace('/terminal-file/','/terminal-package/'):r.artifact_url});
  if(archived)links.push({label:'Original receipt ZIP',href:r.archive_url});
  if(archived&&r.preview_url==='/api/hud/tools/terminal-preview/'+r.task_id+'/'+r.artifact_sha256)links.unshift({label:'Open preview',href:r.preview_url});
 }
 const complete=r.state==='complete',ended=['complete','failed','expired'].includes(r.state);
 const awaitingPreview=complete&&r.operation==='brand_motion_clip'&&!r.archive_url&&(r.archive_attempts??0)<3&&r.archive_state!=='failed';
 return {phase:awaitingPreview?'running':r.state,task_id:r.task_id,terminal:ended&&!awaitingPreview,unavailable:r.state==='uncertain',links,
  text:(employee?r.employee+' · ':'')+name+': '+(complete?(r.archive_url?'The verified ZIP is saved in private HUD storage.':awaitingPreview?'The animation has rendered; saving the actual private playable preview now.':r.operation==='brand_motion_clip'?'The verified ZIP is available, but a private playable preview could not be confirmed.':'Download the verified ZIP generated in the hosted terminal sandbox.')+(employee?' Nothing was published; the actual Groq tool call cost $0.':' Nothing was published; no AI inference was used.'):r.state==='expired'?'The recorded GitHub artifact has expired.':r.state==='failed'?'The fixed task did not deliver an artifact.':r.state==='uncertain'?'Dispatch or artifact confirmation is pending; nothing was retried.':employee?(r.inference_used?'The employee’s verified native tool call cost $0. Awaiting the actual sandbox artifact.':'Employee assignment is queued for the verified free Groq tool call. No model response yet.'):'The terminal request is recorded. The cloud runner will create the ZIP; you can close the HUD. No inference is used.')};
}
// Verified editable Python files use the same normal authenticated chat flow.
function pythonReceipt(r){
 const id=r?.task_id,kind=r?.artifact_type,employee=r?.employee;
 if(r?.source!=='private_python_artifact'||!terminalId.test(id||'')||r.job_id!=='gc-native-python-'+id||!['csv','html','svg'].includes(kind)||!['Mike','Gus','Hank','Saul','Walter'].includes(employee)||r.external_publication!==false||typeof r.inference_used!=='boolean'||!['submitted','running','failed','uncertain','complete'].includes(r.state))throw Error('python_receipt_invalid');
 if(r.inference_used&&(r.provider!=='groq'||r.cost_usd!==0||!Number.isSafeInteger(r.tokens_input)||r.tokens_input<1||!Number.isSafeInteger(r.tokens_output)||r.tokens_output<1||!artHash.test(r.tool_call_sha256||'')))throw Error('python_usage_invalid');
 const complete=r.state==='complete',links=[];
 if(complete){if(!r.inference_used||!artHash.test(r.artifact_sha256||'')||!artHash.test(r.code_sha256||'')||!Number.isSafeInteger(r.artifact_bytes)||r.artifact_bytes<1||r.artifact_bytes>22000||r.artifact_url!=='/api/hud/tools/python-file/'+id+'/'+r.artifact_sha256)throw Error('python_artifact_invalid');if(kind==='html'&&r.preview_url!==undefined){if(r.preview_url!=='/api/hud/tools/python-preview/'+id+'/'+r.artifact_sha256)throw Error('python_preview_invalid');links.push({label:'Open private preview',href:r.preview_url});}links.push({label:'Download editable '+kind.toUpperCase(),href:r.artifact_url});}
 return {phase:r.state,task_id:'py-'+id,artifact_type:kind,terminal:complete||r.state==='failed'||r.state==='uncertain',unavailable:r.state==='uncertain'||r.state==='failed',links,text:employee+' · '+(kind==='html'?'Page draft':kind.toUpperCase())+': '+(complete?(kind==='html'?'Private draft saved. Open the preview or download the editable file. $0; not published.':'The actual Python sandbox created a verified editable file. Download it or open Files. The Groq tool call cost $0; nothing was published.'):r.state==='failed'?'No verified file was created.':r.state==='uncertain'?'The original run is unconfirmed. No blind retry was sent.':r.inference_used?(kind==='html'?'Creating the private draft.':'The $0 native Python tool call is recorded. The isolated VPS is creating the file.'):(kind==='html'?'Queued to build your private page.':'The public-safe task is queued for the verified free model and sandbox.'))};
}
// Known workspace names may be spoken with or without their Operations suffix.
function samePythonProject(a,b){
 const canonical=x=>String(x||'').trim().toLowerCase().replace(/^(creative production|client delivery) operations$/,'$1');
 return !!canonical(a)&&canonical(a)===canonical(b);
}
async function requestPython(op,fetcher){
 let brief=String(op.brief||'').trim(),project;
 const match=/^(?:in |for )?project ([^:\n]+):\s*([\s\S]+)$/i.exec(brief);
 if(match){const data=await projectRead('/api/hud/projects',fetcher),matches=(data.items||[]).filter(p=>samePythonProject(p.title,match[1])&&p.stage!=='closed'&&Number.isSafeInteger(p.revision)&&p.revision>0);
  if(matches.length!==1)return {text:'The exact open project could not be identified. No task was sent.',unavailable:true,terminal:true};
  project={id:matches[0].id,revision:matches[0].revision};brief=match[2].trim();
 }
 const employee=String(op.employee||'Mike').toLowerCase().replace(/^./,c=>c.toUpperCase());
 const r=await fetcher('/api/hud/tools/python',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json'},body:JSON.stringify({artifact_type:String(op.python).toLowerCase(),employee,brief,confirm:'public_safe_python_v1',...(project?{project}:{})})});
 const data=await r.json();if(data?.source==='private_python_artifact'){if(data.artifact_type!==String(op.python).toLowerCase()||data.employee!==employee)throw Error('python_intake_receipt_mismatch');return pythonReceipt(data);}
 const failure={python_public_task_required:'That file request was not accepted by the public-safe file tool. No inference was started.',python_worker_unavailable_or_cap:'The file worker did not admit this assignment because its readiness or capacity gate was closed. No new model call was started.',python_request_unconfirmed:'I could not confirm the original file assignment. I will not submit it twice.'};
 return {text:failure[data?.error]||'The file request was not confirmed. No completed file has been reported.',unavailable:true,terminal:true};
}

export async function readPublicTerminal(id,fetcher=fetch){
 if(isCommercialTask(id))return readCommercial(id,fetcher);
 const python=/^py-[a-f0-9]{32}$/.test(id||'');if(!python&&!terminalId.test(id||''))throw Error('terminal_id_invalid');
 const r=await fetcher(python?'/api/hud/tools/python/'+id.slice(3):'/api/hud/tools/terminal/'+id,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw Error('terminal_status_unconfirmed');
 const receipt=python?pythonReceipt(await r.json()):terminalReceipt(await r.json());
 if(receipt.task_id!==id)throw Error('terminal_receipt_mismatch');
 return receipt;
}

export async function requestBackgroundMusic(spec,fetcher=fetch,id=crypto.randomUUID().replaceAll('-','')){
 const invalid={text:'The original background music request could not be confirmed. No duplicate generation was sent; check Files for its saved audio.',links:[],unavailable:true,terminal:true};
 if(!/^[a-f0-9]{32}$/.test(id)||!['studio','ambient','cinematic','upbeat'].includes(spec?.style)||![4,8,12].includes(spec?.seconds))return invalid;
 const path='/api/hud/tools/background-music',body={client_id:id,style:spec.style,seconds:spec.seconds};
 const check=async response=>{
  const data=await response.json(),j=data?.job;
  if(response.ok&&data.inference_used===false&&j?.id===id&&j.state==='complete'&&j.style===body.style&&j.seconds===body.seconds&&j.title==='Original background music'&&j.bytes===44+96000*spec.seconds&&/^[a-f0-9]{64}$/.test(j.sha256||'')){
   const suffix=id+'/'+j.sha256,preview='/api/hud/tools/original-audio-preview/'+suffix,download='/api/hud/tools/original-audio-file/'+suffix;
   if(j.preview===preview&&j.download===download)return {text:'Original background music: '+spec.seconds+' seconds, '+spec.style+' style. Saved in Files. No model inference used.',links:[{label:'Download original background music',href:download},{label:'Play original background music',href:preview}],terminal:true};
  }
  if(response.status===409&&data?.error==='workforce_stopped')return {text:'STOP is active. No new background music was created.',links:[],unavailable:true,terminal:true};
  return null;
 };
 // One durable request ID; if transport is lost, read the same receipt only.
 try{
  const confirmed=await check(await fetcher(path,{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
  if(confirmed)return confirmed;
 }catch{}
 try{
  return await check(await fetcher(path+'/'+id,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)}))||invalid;
 }catch{return invalid;}
}
export async function runPublicTerminal(operation,fetcher=fetch){
 if(operation?.commercial)return requestCommercial(operation,fetcher);
 if(operation?.appPreview)return (await import('./native-app-preview.mjs')).runPublicAppPreview(operation.appPreview,fetcher);
 if(operation?.background_music)return requestBackgroundMusic(operation.background_music,fetcher);
 if(operation?.task_id)return readPublicTerminal(operation.task_id,fetcher);
 if(operation?.python)return requestPython(operation,fetcher);
 if(!operation){
  const read=async(path,source,decode)=>{const r=await fetcher(path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('terminal_status_unconfirmed');const d=await r.json();if(d?.source!==source||!Array.isArray(d.items)||d.items.length>12)throw Error('terminal_ledger_invalid');return d.items.map(decode);};
  const [files,terminal]=await Promise.allSettled([read('/api/hud/tools/python','private_python_artifact_ledger',pythonReceipt),read('/api/hud/tools/terminal','github_public_terminal_ledger',terminalReceipt)]);
  const rows=[...(files.status==='fulfilled'?files.value:[]),...(terminal.status==='fulfilled'?terminal.value:[])];
  const text=(files.status==='rejected'?'Editable file receipts unavailable.\n':'')+(terminal.status==='rejected'?'Terminal receipts unavailable.\n':'')+(rows.length?rows.map(r=>r.text).join('\n'):'No verified tasks found.');
  return {text,links:rows.flatMap(r=>r.links).slice(0,5),terminal:true,unavailable:files.status==='rejected'||terminal.status==='rejected'};
 }

 const path='/api/hud/tools/terminal',opts={method:operation?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000),
  ...(operation?{headers:{'Content-Type':'application/json'},body:JSON.stringify(typeof operation==='object'?operation:{operation})}:{})};
 const response=await fetcher(path,opts),d=await response.json();
 if(d?.source==='github_public_terminal'||d?.source==='github_employee_terminal')return terminalReceipt(d);
 const errors={terminal_employee_unavailable_or_cap:'Employee terminal work is paused, the worker capability is unavailable, or its shared daily cap is reached. No new inference was sent.',terminal_stopped:'STOP is active. No terminal task was started.',terminal_attempt_in_progress_or_cap:'A fixed terminal task is already in flight or its daily cap was reached.',terminal_github_not_configured:'The existing GitHub App terminal scope is unavailable.'};
 return {text:errors[d?.error]||'The terminal request was not confirmed. Show terminal tasks to recover its original receipt; no retry was sent.',links:[],unavailable:true,terminal:true};
}
export async function pollPublicTerminal(id,visible,confirmed,fetcher=fetch,delay=ms=>new Promise(r=>setTimeout(r,ms))){
 const python=/^py-[a-f0-9]{32}$/.test(id||'');if(!python&&!isCommercialTask(id)&&!terminalId.test(id||''))return;
 let previous='';
 // Bound reads and preserve the long-job window. A visibility change never
 // authorizes a second POST or a different task.
 for(const interval of [900,1600,3000,5000,8000,12000,14000,16000,18000,20000,22000,24000]){
  await delay(interval);if(!visible())return;
  try{
   const receipt=await readPublicTerminal(id,fetcher);if(!visible())return;
   const signature=receipt.phase+'|'+receipt.text;
   if(signature!==previous)confirmed(receipt);
   if(receipt.terminal)return;
   previous=signature;
  }catch{}
 }
}

// Reuse exact native artifact status, not model text or a second POST.
export function mountHostedActionReceipt(container,action,el,visible){
 if(!container.isConnected||!action||action.state!=='complete')return;
 if(['continue_work','ask_walter','read_workforce'].includes(action.kind)){void import('/chat-autonomy.mjs').then(m=>m.mountAutonomyProgress(container)).catch(()=>{});return;}
 const request=/^[a-f0-9]{64}$/.test(action.request_id||'')?action.request_id:null;
 const match=/^gc-native-python-([a-f0-9]{32})$/.exec(action.job_id||'');
 if(request&&!match&&['assign_task','repair_hud'].includes(action.kind)){
  const line=el('div',{className:'rvc-receipt',textContent:'Checking the saved assignment…'});container.append(line);
  if(action.kind==='repair_hud')watchSourceRequest(request,container,line,visible,action.job_id||null);
  else watchTypedWorkReceipt(request,container,line,visible);
  return;
 }
 if(!match||action.kind!=='assign_task'){
  container.append(el('small',{textContent:'The assignment receipt does not yet include a confirmed file or result.'}));return;
 }
 const status=el('div',{className:'rvc-receipt',textContent:'Checking the actual file…'}),files=el('div',{}),check=el('button',{type:'button',className:'rvc-copy',textContent:'Check file'});
 const id='py-'+match[1],active=()=>container.isConnected&&visible();
 let checking=false;
 const update=result=>{
  if(!container.isConnected||result.task_id!==id)return;
  status.textContent=result.text;files.replaceChildren();
  if(result.links?.length)void import('/ask-context.mjs').then(m=>{if(container.isConnected&&files.isConnected)m.mountOwnerStatusCards(files,result.text,false,result.links,'files');}).catch(()=>{for(const link of result.links||[])files.append(el('a',{className:'rvc-copy',href:link.href,textContent:link.label,target:'_blank',rel:'noopener noreferrer'}));});
  check.hidden=result.terminal;
 };
 const read=async()=>{
  if(checking)return;checking=true;check.disabled=true;
  try{const result=await readPublicTerminal(id);update(result);if(!result.terminal&&active())await pollPublicTerminal(id,active,update);}
  catch{if(container.isConnected)status.textContent='File status unavailable. Check the original request again.';}
  finally{checking=false;check.disabled=false;}
 };
 check.onclick=()=>void read();container.append(status,files,check);void read();
}
