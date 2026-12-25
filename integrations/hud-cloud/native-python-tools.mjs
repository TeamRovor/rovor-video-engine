// This module is identical in the VPS worker and private Cloudflare controller.
// The only model-selected executable content is bounded Python for a fixed
// artifact type in a separate networkless, nonroot sandbox.
export const NATIVE_PYTHON_FORMAT='rovor.native_python.v1';
export const PYTHON_SANDBOX_FORMAT='rovor.python_sandbox.v1';
export const PYTHON_IMAGE='sha256:8f4d8ec8d5b2dfa4e337d6d8daf296a1f71203635ba2a1986873e3f617ec8391';
export const NATIVE_PYTHON_JOB=/^gc-native-python-[a-f0-9]{32}$/;
export const PYTHON_KINDS=Object.freeze(['csv','html','svg']);
const NAME='run_python_artifact',ID=/^[A-Za-z0-9_-]{1,128}$/;
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k;
const bytes=s=>new TextEncoder().encode(s).length;
const secret=/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|AIza|sk-|xox[baprs]-)[A-Za-z0-9_-]{16,}|(?:api[_-]?key|access[_-]?token|password|secret)\s*[:=]\s*[^\s]{8,}/i;
const clean=(s,max)=>typeof s==='string'&&s.trim()&&bytes(s)<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s)&&!secret.test(s);
export const pythonBrief=s=>clean(s,1200)&&!/(?:https?:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:ssh|api key|credential|private key|password)\b)/i.test(s);
const codeValid=s=>clean(s,8192);
export function nativePythonPrompt(kind,brief){return PYTHON_KINDS.includes(kind)&&pythonBrief(brief)?JSON.stringify({format:NATIVE_PYTHON_FORMAT,artifact_type:kind,brief}):null;}
export function parseNativePythonPrompt(text){try{const p=JSON.parse(text);return keys(p,'artifact_type,brief,format')&&nativePythonPrompt(p.artifact_type,p.brief)===text?p:null;}catch{return null;}}
const envelope=(id,kind,code)=>({format:NATIVE_PYTHON_FORMAT,id,name:NAME,arguments:{artifact_type:kind,code}});
export function parseNativePythonReceipt(text,kind){
 if(!PYTHON_KINDS.includes(kind)||typeof text!=='string'||text.length>11500)return null;
 try{const p=JSON.parse(text);return keys(p,'arguments,format,id,name')&&p.format===NATIVE_PYTHON_FORMAT&&typeof p.id==='string'&&ID.test(p.id)&&p.name===NAME&&keys(p.arguments,'artifact_type,code')&&p.arguments.artifact_type===kind&&codeValid(p.arguments.code)&&JSON.stringify(envelope(p.id,kind,p.arguments.code))===text?p:null;}catch{return null;}
}
export function nativePythonReceipt(doc,kind){
 if(!PYTHON_KINDS.includes(kind)||!Array.isArray(doc?.choices)||doc.choices.length!==1)return null;
 const c=doc.choices[0],m=c?.message,t=m?.tool_calls?.[0],f=t?.function;
 if(c?.finish_reason!=='tool_calls'||!m||m.role!==undefined&&m.role!=='assistant'||m.content!=null&&(typeof m.content!=='string'||m.content.trim())||m.function_call!=null||!Array.isArray(m.tool_calls)||m.tool_calls.length!==1||t?.type!=='function'||typeof t.id!=='string'||!ID.test(t.id)||f?.name!==NAME||typeof f.arguments!=='string'||f.arguments.length>10500)return null;
 let a;try{a=JSON.parse(f.arguments);}catch{return null;}
 if(!keys(a,'artifact_type,code')||a.artifact_type!==kind||!codeValid(a.code))return null;
 // Preserve the actual string-byte content and reject duplicate keys or
 // alternate object encodings that would disappear under JSON.parse.
 const compact=f.arguments.replace(/"(?:[^"\\]|\\.)*"|\s+/gs,m=>m[0]==='"'?m:'');
 const expected=JSON.stringify({artifact_type:kind,code:a.code}),reverse=JSON.stringify({code:a.code,artifact_type:kind});
 if(compact!==expected&&compact!==reverse)return null;
 const e=envelope(t.id,kind,a.code);
 return JSON.stringify(e).length<=11500?e:null;
}
export function prepareNativePythonRequest(job,route){
 if(!NATIVE_PYTHON_JOB.test(job?.id||'')||route?.route!=='groq/openai/gpt-oss-20b'||route.provider!=='groq'||route.actual_model!=='openai/gpt-oss-20b')return null;
 const p=parseNativePythonPrompt(job.prompt);if(!p)return null;
 return {mode:{kind:'native_python',artifact_type:p.artifact_type},request:{model:route.route,stream:false,max_tokens:4096,messages:[
 {role:'system',content:'Use the real run_python_artifact function once. Generate substantive Python 3 code to satisfy the public task. Print ONLY the final complete UTF-8 CSV, HTML, or SVG to stdout (no explanation, markdown fences, file writes, or network). Standard library safe modules math, statistics, decimal, fractions, itertools, functools, collections, csv, json, io.StringIO, re, datetime, calendar, textwrap, html, string and random only. HTML has strict balanced ordinary document tags, optional safe inline CSS, no scripts, external resources or forms. SVG uses simple local shapes and text, no external references. CSV must have a header and consistent columns without formulas. No credentials, private data, external actions, requests for a host shell, file access or publication. The trusted broker runs the script in an isolated container; never claim it already ran.'},
 {role:'user',content:job.prompt}],tools:[{type:'function',function:{name:NAME,description:'Execute Python in the restricted networkless artifact sandbox and save its exact stdout as the requested file type.',parameters:{type:'object',properties:{artifact_type:{type:'string',enum:[p.artifact_type]},code:{type:'string',description:'Complete bounded Python script printing only the requested file.'}},required:['artifact_type','code'],additionalProperties:false},strict:true}}],tool_choice:'auto'}};
}
export const nativePythonAdmissionSql=(job,now)=>`(${job} NOT LIKE 'gc-native-python-%' OR EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=n.series_approved_at WHERE n.job_id=${job} AND n.expires_at>${now} AND z.expires_at>${now}))`;
export const pythonExecutionIdleSql=now=>`NOT EXISTS(SELECT 1 FROM hud_native_python_attempts WHERE state='running' AND expires_at>${now})`;
