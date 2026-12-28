// The model has already selected assign_task. Preserve an explicitly
// requested new file format rather than sending it to the prose-only lane.
// Only the existing sandbox, scope and free-route admission can create bytes.
import {queueNativePython} from './native-python.mjs';
import {naturalWorkRole} from './approved-workforce.mjs';
import {pythonBrief} from './native-python-tools.mjs';
const capable=new Set(['Mike','Gus','Hank','Saul','Walter']);
const projects=[[/\bcreative production(?: operations)? project\b/i,'7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1','Creative Production'],[/\bclient delivery(?: operations)? project\b/i,'1cefd927-4346-4b7e-8fe0-0c84b77a51a1','Client Delivery'],[/\b(?:rovor digital operating system|rovor business operations|business operations) project\b/i,'a8c81b20-2dd6-4cf6-a839-881339d22901','Business Operations']];
const blocked=text=>({failed:true,text});
export function hostedArtifactFormat(text){
 if(typeof text!=='string'||/^\s*(?:explain|describe|teach|how to|how do)\b/i.test(text)||!/\b(?:create|make|build|generate|prepare|produce|draft)\b/i.test(text)||/\b(?:deploy|publish|overwrite|merge|push|edit the existing)\b/i.test(text))return null;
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
 let project=null,projectLabel=null;
 const matches=projects.filter(([pattern])=>pattern.test(text));
 if(matches.length>1)return blocked('The file request names multiple projects. No file was started in the wrong project.');
 if(matches.length===1){
  const [,id,label]=matches[0];
  const p=await env.DB.prepare("SELECT id,revision FROM hud_project_revisions WHERE id=? AND stage<>'closed' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)").bind(id,id).first();
  if(!p)return blocked('The requested project is unavailable. No file task was substituted.');
  project={id:p.id,revision:p.revision};projectLabel=label;
 }else if(/\b(?:save|store|attach|link)\b.{0,80}\b(?:in|to|under)\b.{0,60}\bproject\b/i.test(text))return blocked('The requested project could not be identified. No file was saved into a different project.');
 const r=await queueNativePython(env,{confirm:'public_safe_python_v1',artifact_type:format,brief:text,employee,...(project?{project}:{})},now);
 const d=r.body;
 if(![200,202].includes(r.status)||!/^gc-native-python-[a-f0-9]{32}$/.test(d?.job_id||''))return blocked('The real file tool could not accept this request. No text-only assignment was substituted.');
 if(d.state==='failed'||d.state==='uncertain')return blocked('The existing file request did not complete. No file was claimed.');
 const label=employee===specialist?employee:employee+' (file execution for '+specialist+')';
 return {state:d.state==='complete'?'complete':d.state==='running'?'running':'queued',job_id:d.job_id,text:d.state==='complete'?label+' has saved the verified '+format.toUpperCase()+' file.':label+' has the real '+format.toUpperCase()+' file task '+(d.state==='running'?'in progress':'queued')+(project?' in '+projectLabel+'.':'.')+' The editable file will be saved when execution succeeds.'};
}
