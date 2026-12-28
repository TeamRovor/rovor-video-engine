// The model has already selected assign_task. Preserve an explicitly
// requested new file format rather than sending it to the prose-only lane.
// Only the existing sandbox, scope and free-route admission can create bytes.
import {queueNativePython} from './native-python.mjs';
import {naturalWorkRole} from './approved-workforce.mjs';
import {pythonBrief} from './native-python-tools.mjs';
const capable=new Set(['Mike','Gus','Hank','Saul','Walter']);
const creative='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const blocked=text=>({failed:true,text});
export function hostedArtifactFormat(text){
 if(typeof text!=='string'||/\b(?:explain|describe|teach|how to|how do)\b/i.test(text)||!/\b(?:create|make|build|generate|prepare|produce|draft)\b/i.test(text)||/\b(?:deploy|publish|overwrite|merge|push|edit the existing)\b/i.test(text))return null;
 const formats=['csv','html','svg'].filter(f=>new RegExp('\\b'+f+'\\b','i').test(text));
 // Don't reinterpret a request to inspect a format or convert multiple
 // files; require the actual requested deliverable to name its format.
 return formats.length===1&&new RegExp('\\b(?:create|make|build|generate|prepare|produce|draft)\\s+(?:(?:an?|one|new|editable|private|reusable|actual|public-safe)\\s+){0,5}'+formats[0]+'\\b','i').test(text)?formats[0]:null;
}
export async function queueHostedArtifactDecision(env,text,now){
 const format=hostedArtifactFormat(text);
 if(!format)return null;
 if(!pythonBrief(text))return blocked('The file instruction is outside the existing authorized file tool. No written response was substituted for a file.');
 const specialist=naturalWorkRole(text).employee;
 // Creative specialists do not yet have an authorized Python execution
 // lane. Gus operates the existing file tool, retaining the requested scope.
 const employee=capable.has(specialist)?specialist:'Gus';
 let project=null;
 if(/\bcreative production(?: operations)? project\b|\bcreative production project\b/i.test(text)){
  const p=await env.DB.prepare("SELECT id,revision FROM hud_project_revisions WHERE id=? AND stage<>'closed' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)").bind(creative,creative).first();
  if(!p)return blocked('The requested creative production project is unavailable. No file task was substituted.');
  project={id:p.id,revision:p.revision};
 }
 const r=await queueNativePython(env,{confirm:'public_safe_python_v1',artifact_type:format,brief:text,employee,...(project?{project}:{})},now);
 const d=r.body;
 if(![200,202].includes(r.status)||!/^gc-native-python-[a-f0-9]{32}$/.test(d?.job_id||''))return blocked('The real file tool could not accept this request. No text-only assignment was substituted.');
 if(d.state==='failed'||d.state==='uncertain')return blocked('The existing file request did not complete. No file was claimed.');
 const label=employee===specialist?employee:employee+' (file execution for '+specialist+')';
 return {state:d.state==='complete'?'complete':d.state==='running'?'running':'queued',job_id:d.job_id,text:d.state==='complete'?label+' has saved the verified '+format.toUpperCase()+' file.':label+' has the real '+format.toUpperCase()+' file task '+(d.state==='running'?'in progress':'queued')+(project?' in Creative Production.':'.')+' The editable file will be saved when execution succeeds.'};
}
