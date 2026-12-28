// Versioned native tool call: no model-supplied shell, path, URL, private text
// or GitHub credentials. The user has authorized exactly one public recipe.
export const NATIVE_TERMINAL_FORMAT='rovor.native_terminal.v1';
export const NATIVE_TERMINAL_JOB=/^gc-native-terminal-[a-f0-9]{32}$/;
export const NATIVE_TERMINAL_OPERATIONS=Object.freeze(['website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene']);
const ID=/^[A-Za-z0-9_-]{1,128}$/,name='run_public_terminal_recipe';
const valid=op=>NATIVE_TERMINAL_OPERATIONS.includes(op);
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k;
export const nativeTerminalPrompt=operation=>valid(operation)?JSON.stringify({format:NATIVE_TERMINAL_FORMAT,operation}):null;
export function parseNativeTerminalPrompt(prompt){try{const p=JSON.parse(prompt);return keys(p,'format,operation')&&nativeTerminalPrompt(p.operation)===prompt?p.operation:null;}catch{return null;}}
const envelope=(id,operation)=>({format:NATIVE_TERMINAL_FORMAT,id,name,arguments:{operation}});
export function nativeTerminalReceipt(doc,operation){
 if(!valid(operation)||!Array.isArray(doc?.choices)||doc.choices.length!==1)return null;
 const c=doc.choices[0],m=c?.message;
 if(c?.finish_reason!=='tool_calls'||!m||m.role!==undefined&&m.role!=='assistant'||m.content!=null&&(typeof m.content!=='string'||m.content.trim())||m.function_call!=null||!Array.isArray(m.tool_calls)||m.tool_calls.length!==1)return null;
 const t=m.tool_calls[0],f=t?.function;
 if(t?.type!=='function'||typeof t.id!=='string'||!ID.test(t.id)||f?.name!==name||typeof f.arguments!=='string'||f.arguments.length>300||f.arguments.replace(/\s/g,'')!==JSON.stringify({operation}))return null;
 let args;try{args=JSON.parse(f.arguments);}catch{return null;}
 if(!keys(args,'operation')||args.operation!==operation)return null;
 return envelope(t.id,operation);
}
export function parseNativeTerminalReceipt(text,operation){
 if(!valid(operation)||typeof text!=='string'||text.length>1000)return null;
 let v;try{v=JSON.parse(text);}catch{return null;}
 if(!keys(v,'arguments,format,id,name')||v.format!==NATIVE_TERMINAL_FORMAT||typeof v.id!=='string'||!ID.test(v.id)||v.name!==name||!keys(v.arguments,'operation')||v.arguments.operation!==operation)return null;
 return JSON.stringify(envelope(v.id,operation))===text?v:null;
}
export function prepareNativeTerminalRequest(job,route){
 if(!NATIVE_TERMINAL_JOB.test(job?.id||'')||route?.route!=='groq/openai/gpt-oss-20b'||route.provider!=='groq'||route.actual_model!=='openai/gpt-oss-20b')return null;
 const operation=parseNativeTerminalPrompt(job.prompt);if(!operation)return null;
 return {mode:{kind:'native_terminal',operation},request:{model:route.route,stream:false,max_tokens:512,messages:[
  {role:'system',content:'Use the real run_public_terminal_recipe function once for the exact approved public asset. The trusted executor creates the deliverable, not your text. Do not claim execution or request any other tool, data, command, external action or publication.'},
  {role:'user',content:job.prompt}],tools:[{type:'function',function:{name,description:'Request the exact authorized public terminal recipe; it produces downloadable assets in the existing isolated cloud terminal.',parameters:{type:'object',properties:{operation:{type:'string',enum:[operation]}},required:['operation'],additionalProperties:false},strict:true}}],tool_choice:'auto'}};
}
// Used by both selection and authorization. Only the actual queue record in
// the still-active standing window confers inference authority.
export const nativeTerminalAdmissionSql=(job,now)=>`(${job} NOT LIKE 'gc-native-terminal-%' OR EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 n JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=n.series_approved_at WHERE n.job_id=${job} AND n.expires_at>${now} AND z.expires_at>${now}))`;
