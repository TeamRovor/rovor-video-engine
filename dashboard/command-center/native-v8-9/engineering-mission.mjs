// Pure validators and formatters for the pinned public engineering register.
export function engineeringEvidence(state){
 if(state?.mode!=='verified'||!Array.isArray(state.tasks)||typeof state.sha!=='string'||!/^[a-f0-9]{7,64}$/i.test(state.sha))return null;
 const counts={active:0,blocked:0,ready:0,done:0};
 for(const t of state.tasks)if(Object.hasOwn(counts,t?.status))counts[t.status]++;
 return {counts,sha:state.sha.slice(0,8)};
}

// The existing GitHub loader supplies one exact canonical public coordination
// record. No private project, credentials, prompts, or evidence log is copied.
// The roadmap is a dated engineering plan, never execution telemetry.
export function engineeringMission(state,now=Date.now()){
 const m=state?.mission,reg=m?.register,sha=state?.sha;
 const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 if(state?.mode!=='verified'||!(/^[a-f0-9]{40}$/i.test(sha||''))||
  !Number.isSafeInteger(state.updated)||state.updated>now+5000||now-state.updated>600000||
  m?.id!=='hud-hosted-worker-employee-dispatch-20261222'||
  !['ready','active','blocked','done'].includes(m.status)||
  !text(m.title,240)||!text(m.next_action,4000)||!text(m.acceptance,3000)||
  !text(m.updated_at,40)||!Number.isFinite(Date.parse(m.updated_at))||
  !text(reg?.revision,80)||!text(reg?.scope,2000)||!Array.isArray(reg?.roadmap)||
  reg.roadmap.length<1||reg.roadmap.length>8)return null;
 const seen=new Set(),gates=new Set(),roadmap=[];
 for(const g of reg.roadmap){
  if(!text(g?.gate,150)||gates.has(g.gate)||!Array.isArray(g.features)||!g.features.length||g.features.length>40)return null;
  gates.add(g.gate);const features=[];
  for(const f of g.features){
   if(!Array.isArray(f)||f.length!==4||!(/^[a-z0-9-]{1,80}$/.test(f[0]||''))||seen.has(f[0])||
    !text(f[1],1200)||!text(f[2],3000)||!text(f[3],3000)||seen.size>=100)return null;
   seen.add(f[0]);features.push({id:f[0],goal:f[1],recordedState:f[2],acceptance:f[3]});
  }
  roadmap.push({gate:g.gate,features});
 }
 return {id:m.id,title:m.title,status:m.status,updatedAt:m.updated_at,sha,
  source:'https://github.com/TeamRovor/rovor-video-engine/blob/'+sha+'/coordination/tasks.json',
  nextAction:m.next_action,acceptance:m.acceptance,revision:reg.revision,scope:reg.scope,roadmap};
}
export function engineeringHandoff(m){
 if(!m)return '';
 return ['ROVOR / Shared engineering handoff (public repository plan; not live inference evidence)',
  'Source: '+m.source,'Record: '+m.id,'Updated: '+m.updatedAt,'Roadmap: '+m.revision,
  'Objective: '+m.title,'Scope: '+m.scope,'Recorded task status: '+m.status,
  'Next unfinished action: '+m.nextAction,'Acceptance: '+m.acceptance,
  'Before changing anything, read current main and the canonical task; coordinate claims, do not duplicate work. Verify live results independently. Keep the existing STOP, $0 policy and Mac-free architecture.',
  ...m.roadmap.flatMap(g=>['',g.gate,...g.features.map(f=>'- '+f.id+': '+f.goal+'\n  Recorded plan state: '+f.recordedState+'\n  Acceptance: '+f.acceptance)])].join('\n');
}
/** Prepare only the reviewed public task context. This is editable unsent
 *  text in a new conversation, never an inference or a private-project export. */
export function publicMissionPrompt(m){
 if(!m||!(/^[a-f0-9]{40}$/.test(m.sha||''))||m.source!=='https://github.com/TeamRovor/rovor-video-engine/blob/'+m.sha+'/coordination/tasks.json')return null;
 const bounded=(value,n)=>typeof value==='string'?(value.length>n?value.slice(0,n-15)+' [truncated]':value):'';
 const parts=[
  'ROVOR Digital — current shared public engineering mission (not live execution evidence).',
  'Pinned public source: '+m.source+' · roadmap '+bounded(m.revision,80),
  'Objective: '+bounded(m.title,240),
  'Next action: '+bounded(m.nextAction,1000),
  'Acceptance: '+bounded(m.acceptance,700),
  'Constraints: Mac-free cloud runtime, hard $0 AI inference, preserve STOP, exact receipts and scoped owner-approved changes. Never imply an action or provider is working from a catalog or a draft.',
  'Scope of the operating system:'
 ];
 let omitted=0;
 for(const g of m.roadmap||[])for(const f of g.features||[]){
  const line='- '+bounded(f.id,50)+': '+bounded(f.goal,100);
  if(parts.join('\n').length+line.length<=4700)parts.push(line);else omitted++;
 }
 if(omitted)parts.push(omitted+' additional criteria are in the pinned public plan.');
 parts.push('Use this public context to help with my next request. Distinguish proposed work from executed work; do not claim access to private files, provider credentials or production tools. What concrete useful next step can we take?');
 const result=parts.join('\n');return result.length<=5200?result:null;
}
