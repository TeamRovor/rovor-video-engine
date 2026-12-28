// Attach only a bounded, digest-verified public business reference to an
// explicitly ROVOR-scoped normal chat question before provider authorization.
// The original persisted conversation, consent, model selection and lease
// remain unchanged. No private project memory or arbitrary repo path is read.
import {businessTemplateContext,businessTemplatePaths} from './business-template-context.mjs';
import {readPublicProjectMemory} from './public-project-memory.mjs';
import {projectContextAnchor,projectContextDeclined} from '../../dashboard/command-center/native-v8-9/ask-context.mjs';
const progress=/\b(?:progress|backlog|roadmap|prior work|past work|completed|finished|outstanding|unfinished|project history|task history|next task|next milestone|project status)\b/i;
const useReference=/\b(?:template|intake|onboarding|proposal|quote|offer|delivery|handoff|acceptance|statement of work|business direction)\b/i;
const decline=/\b(?:do not|don't|never|without|no)\b[^.\n]{0,60}\b(?:repo(?:sitory)?|source|reference|template|context)\b/i;
const secret=/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|AIza|sk-|xox[baprs]-)[A-Za-z0-9_-]{16,}|(?:api[ _-]?key|access[ _-]?token|password|secret)\s*[:=]\s*[^\s]{8,}/i;
export async function withHostedPublicBusinessReference(env,request,result){
 const job=result?.body?.job,q=job?.request,m=q?.messages;
 if(result?.status!==200||q?.context!==false||q.context_mode==='off'||q.repo_file!==undefined||!Array.isArray(m)||!m.length||m.length>=30||m.at(-1)?.role!=='user')return result;
 const prompt=m.at(-1).content;
 if(typeof prompt!=='string'||prompt.length>2000||decline.test(prompt)||projectContextDeclined(prompt)||secret.test(prompt))return result;
 const anchor=projectContextAnchor(m);
 if(!anchor||anchor.length>2000||decline.test(anchor)||secret.test(anchor))return result;
 const task={kind:'plan',title:'Current ROVOR business reference request',prompt:anchor,task_id:'rovor-chat-public-reference'};
 const template=useReference.test(anchor)&&businessTemplatePaths(task).length>0;
 if(!template&&!progress.test(anchor))return result;
 try{
  let text=null;
  if(template){
   const ref=await businessTemplateContext(env,request,task,env.ROVOR_HUD_RELEASE_SHA);
   if(ref.state==='verified'&&ref.files.length)text=ref.text;
  }else text=await readPublicProjectMemory(env,request);
  if(typeof text!=='string'||!text.trim()||text.length>4000||secret.test(text))return result;
  const chars=m.reduce((n,a)=>n+(typeof a?.content==='string'?a.content.length:40001),0);
  if(chars+text.length>40000)return result;
  // Prepend the public reference immediately before the exact final question,
  // never change the owner-provided content or send it to another service.
  return {...result,body:{...result.body,job:{...job,request:{...q,messages:[...m.slice(0,-1),{role:'user',content:text},m.at(-1)]}}}};
 }catch{return result;}
}
