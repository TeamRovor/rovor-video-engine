// A broad command is real project work, not a cosmetic HUD-only scan.
// Explicit engineering repair prompts retain the existing source workflow.
const SOURCE=/\b(?:hud|github|repository|source code|interface)\b/i;
export async function runAutonomyCommand(text,fetcher=fetch){
 const source=SOURCE.test(text),options={method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'}};
 const ready=await fetcher('/api/hud/chat/ready',{...options,body:'{}',signal:AbortSignal.timeout(8000)});
 if(!ready.ok)return {error:'Use your existing signed-in HUD access.'};
 const r=await fetcher('/api/hud/chat/evolve',{...options,cache:'no-store',body:JSON.stringify({confirm:source?'continue_public_hud_improvements_v1':'continue_public_business_work_v1'}),signal:AbortSignal.timeout(30000)}),d=await r.json();
 if(!r.ok)return {error:d.error==='workforce_stopped'?'STOP is active. Type Start workforce to resume authorized work.':d.error==='standing_authorization_inactive'?'The recurring work window is inactive.':'Autonomous work was not confirmed. Your instruction is preserved.'};
 if(d.inference_started!==false||d.mac_required!==false)throw Error('autonomy_unconfirmed');
 if(source){
  const messages={already_working:'The workforce is handling an exact HUD change. No duplicate assignment was created.',awaiting_review:'A real source change is undergoing independent review.',queued:'An approved HUD improvement is queued. The cloud workforce will continue.',outcome_unknown:'An existing source attempt has an unknown outcome. No blind retry was started.',recently_scanned:'The source scanner checked recently; no duplicate scan was started.',waiting:'The existing source lane is occupied or awaiting its safe handoff.',no_new_exact_candidate:'The approved HUD source was checked. No additional exact repair was queued.'};
  if(d.source!=='authorized_hud_autonomy'||!Object.hasOwn(messages,d.state)||d.job_id!==null&&!/^gc-patch-src-[a-f0-9]{40}$/.test(d.job_id||''))throw Error('autonomy_unconfirmed');
  return {source:true,text:messages[d.state],job:d.job_id,queued:d.state==='queued'};
 }
 if(d.source!=='authorized_business_autonomy'||typeof d.project_present!=='boolean'||!['queued','already_working','project_created','waiting','no_current_project'].includes(d.state)||![d.active_jobs,d.active_terminal,d.saved_project_results].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100))throw Error('business_autonomy_unconfirmed');
 const labels={queued:'A real project assignment or independent review is queued. The VPS will execute it without another instruction.',already_working:'The workforce is already doing real project or terminal work. No duplicate assignment was created.',project_created:'The actual private project has been created from verified work.',waiting:'The current project has no additional ready task at this moment; the existing authorized workforce continues.',no_current_project:'No current verified business project is available yet; no placeholder task was fabricated.'};
 return {source:false,text:labels[d.state]+' '+d.saved_project_results+' verified project result'+(d.saved_project_results===1?'':'s')+' saved; '+d.active_jobs+' active job'+(d.active_jobs===1?'':'s')+', '+d.active_terminal+' active terminal task'+(d.active_terminal===1?'':'s')+'.',links:d.project_present?[{label:'Projects',href:'/#workspace=projects'}]:[],queued:d.state==='queued'};
}
