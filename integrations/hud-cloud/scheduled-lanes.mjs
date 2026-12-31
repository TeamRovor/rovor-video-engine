// Isolate existing cron lanes without adding a clock, changing STOP,
// creating work, or granting any new model/GitHub authority. The authoritative
// VPS runs discovery independently of workforce maintenance and receipts.
// Stateless edge callers retain discovery-before-workforce ordering.
const fail=async(fn,code)=>{
 try {await fn();return null;}
 catch{return code;}
};
const safeFailure={
 chat:'scheduled_chat_maintenance_failed',
 discovery:'scheduled_native_discovery_failed',
 workforce:'scheduled_workforce_tick_failed',
 receipt:'scheduled_workforce_receipt_failed',
 patch:'scheduled_github_patch_failed'
};
// One authoritative Node process owns this set. Edge isolates and local
// callers keep the original stateless behavior. Never time out and replay
// an outstanding side effect. Release a lease only when its promise settles.
let active=null;
export function enableVpsLaneIsolation(){active??=new Set();}
async function runLane(name,execute){
 if(!active)return execute();
 if(active.has(name))return 'scheduled_'+name+'_still_running';
 active.add(name);
 const started=Date.now();
 try{return await execute();}
 finally{
  active.delete(name);
  const ms=Math.max(0,Date.now()-started);
  console.log(JSON.stringify({event:'hud_scheduled_lane',lane:name,ms}));
 }
}
// Receipt and cron wake the same isolated patch lane; no overlapping writer.
export async function runGithubPatchLane(patch){
 return runLane('patch',()=>fail(patch,safeFailure.patch));
}
export async function runCloudScheduledLanes({maintain,discover,workforce,record,refreshCatalogs,patch,artwork=null,terminal=null,clock=Date.now}={}){
 if([maintain,discover,workforce,record,refreshCatalogs,patch,clock].some(fn=>typeof fn!=='function'))
  throw Error('scheduled_lanes_not_configured');
 const work=async()=>{
  const discoveryFailure=active?null:await fail(discover,safeFailure.discovery);
  const startedAt=clock();
  let result={status:503,body:{error:'scheduled_workforce_tick_failed',dispatched:0,inference_completed:false}};
  const workforceFailure=await fail(async()=>{result=await workforce(startedAt);},safeFailure.workforce);
  // An interrupted/failed tick is a scheduled wakeup, NOT a model execution.
  // Even on inference failure, persist an honest failed wakeup if possible.
  const receiptFailure=await fail(()=>record(startedAt,Math.max(startedAt,clock()),result),safeFailure.receipt);
  return workforceFailure||receiptFailure||discoveryFailure;
 };
 const outcomes=await Promise.all([
  // Preserve completed terminal output before lower-value catalog refresh.
  typeof terminal==='function'?runLane('terminal',()=>fail(terminal,null)):Promise.resolve(null),
  runLane('maintenance',()=>fail(maintain,safeFailure.chat)),
  runLane('workforce',work),
  // Discovery and hosted maintenance admit work through persistent gates.
  // A slow GitHub read must not hold the workforce+receipt lease, nor may a
  // slow receipt stall discovery. As on other VPS lanes, never replay in-flight work.
  active?runLane('discovery',()=>fail(discover,safeFailure.discovery)):Promise.resolve(null),
  // Provider catalogs are optional GET-only telemetry; failure must not
  // suppress inference or GitHub patch work, as in the prior implementation.
  runLane('catalog',()=>fail(refreshCatalogs,null)),
  runGithubPatchLane(patch),
  // Artwork owns its separate quota reservation; a slow visual model must
  // never delay the dispatch or GitHub patch branches.
  typeof artwork==='function'?runLane('artwork',()=>fail(artwork,null)):Promise.resolve(null)
 ]);
 const problem=outcomes.find(code=>code!==null);
 if(problem)throw Error(problem); // Fixed codes only: no secrets/error bodies.
 return {status:'completed'};
}
