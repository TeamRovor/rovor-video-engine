// Host the existing application and its authoritative SQLite connection in a
// single VPS process. No second scheduler starts while Cloudflare owns D1.
import {Script} from 'node:vm';
import {spawnSync} from 'node:child_process';
import {createEdgeVerifier} from './edge-envelope.mjs';
import {openHudDatabase} from './sqlite-d1.mjs';
import {EMPLOYEE_GATEWAY} from '../employee-portal-gateway.mjs';
import {githubAppConfigured} from '../github-app.mjs';
import {createVpsArtworkBridge,admitArtworkBridge,ART_ADMIT} from './artwork-bridge.mjs';
const canonical='https://rovor-hud-telemetry.rovordigital.workers.dev';
const employee='https://employees.rovordigital.com';
// Compile the exact classic browser script without ever executing it.  This
// trusted Node-only callback is not available to the edge or model response.
export function validateHudClassicScript(source){
 if(typeof source!=='string'||!source.length)return false;
 try{new Script(source,{filename:'hud-chat.js'});return true;}
 catch(error){if(error instanceof SyntaxError)return false;throw error;}
}
// Node's fixed syntax-check mode parses module syntax without loading imports
// or executing any submitted code. Give the child no service credentials.
export function validateHudModuleSyntax(source){
 if(typeof source!=='string'||!source.length||Buffer.byteLength(source)>400000)return false;
 const checked=spawnSync(process.execPath,['--check','--input-type=module'],{input:source,encoding:'utf8',timeout:3000,maxBuffer:1_000_000,env:{},stdio:['pipe','ignore','pipe']});
 if(checked.error||checked.signal)return null;
 if(checked.status===0)return true;
 return checked.status===1&&typeof checked.stderr==='string'&&checked.stderr.includes('SyntaxError:')?false:null;
}
// Plain .js/.cjs files may be classic scripts, ES modules or CommonJS. Reject
// only a replacement that parses as none of them. Nothing is executed.
export function validateHudScriptSyntax(source){
 if(typeof source!=='string'||!source.length)return false;
 try{new Script(source);return true;}catch(error){if(!(error instanceof SyntaxError))throw error;}
 const module=validateHudModuleSyntax(source);
 if(module!==false)return module;
 const checked=spawnSync(process.execPath,['--check','--input-type=commonjs'],{input:source,encoding:'utf8',timeout:3000,maxBuffer:1_000_000,env:{},stdio:['pipe','ignore','pipe']});
 if(checked.error||checked.signal)return null;
 if(checked.status===0)return true;
 return checked.status===1&&checked.stderr.includes('SyntaxError:')?false:null;
}
// compile() builds bytecode only; isolated mode ignores local modules and env.
export function validateHudPythonSyntax(source){
 if(typeof source!=='string'||!source.length||Buffer.byteLength(source)>400000)return false;
 const checked=spawnSync('python3',['-I','-c','import sys;compile(sys.stdin.buffer.read(),"proposal.py","exec")'],{input:source,encoding:'utf8',timeout:3000,maxBuffer:1_000_000,env:{PATH:process.env.PATH||''},stdio:['pipe','ignore','pipe']});
 if(checked.error||checked.signal)return null;
 if(checked.status===0)return true;
 return checked.status===1&&/(?:SyntaxError|IndentationError|TabError):/.test(checked.stderr)?false:null;
}
export function createVpsHudRuntime({application,environment,filename,edgeSecret,clock=Date.now}){
 if(typeof application?.fetch!=='function')throw Error('hud_application_missing');
 // The authoritative VPS migration retained the approved GitHub App but
 // omitted its former Worker discovery flag. Restore read-only discovery on
 // this single scheduler if configuration is present; explicit false wins.
 const discovery=environment?.ROVOR_NATIVE_DISCOVERY_ENABLED===undefined&&githubAppConfigured(environment)?{ROVOR_NATIVE_DISCOVERY_ENABLED:'true'}:{};
 const verify=createEdgeVerifier(edgeSecret,{clock}),DB=openHudDatabase(filename),env={...environment,...discovery,DB,ROVOR_VPS_PACKET_CAPACITY:true,ROVOR_VPS_SCRIPT_SYNTAX_CHECK:validateHudClassicScript,ROVOR_VPS_JS_SYNTAX_CHECK:validateHudScriptSyntax,
  // Register Python only when it runs: an always-unavailable check would hold reviews.
  ...(validateHudPythonSyntax('pass\n')===true?{ROVOR_VPS_PYTHON_SYNTAX_CHECK:validateHudPythonSyntax}:{}),ROVOR_VPS_MODULE_SYNTAX_CHECK:validateHudModuleSyntax};
 const bridge=environment?.ROVOR_ARTWORK_ENABLED==='1'?createVpsArtworkBridge({account:environment.ROVOR_ARTWORK_ACCOUNT_SHA256,secret:edgeSecret,clock}):null;
 if(bridge){env.AI=bridge;env.ROVOR_VPS_ARTWORK_BRIDGE=true;}
 let closed=false;const pending=new Set();
 async function dispatch(original){
  if(closed)return new Response('Unavailable',{status:503});
  try{if(bridge&&new URL(original.url).pathname.includes('/api/hud/tools/artwork-request'))await bridge.refresh();return await application.fetch(original,env,{waitUntil(promise){const p=Promise.resolve(promise);pending.add(p);p.finally(()=>pending.delete(p)).catch(()=>{});}});}
  catch{return new Response('Unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
 }
 const deny=()=>new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
 return Object.freeze({
  async fetch(request){
   if(closed)return new Response('Unavailable',{status:503});
   let original;try{original=await verify(request);}catch{return deny();}if(!original)return deny();
   if(new URL(original.url).pathname===ART_ADMIT)return admitArtworkBridge(env,original,clock());
   return dispatch(original);
  },
  // Direct owner-facing DNS route to the VPS. Reuse the SAME browser-cookie
  // and CSRF boundary, restricted route list and framing logic already used
  // by the company domain. No Cloudflare Worker or D1 call is needed here.
  async fetchEmployee(request){
   const u=new URL(request.url);if(u.origin!==employee||u.pathname.startsWith(EMPLOYEE_GATEWAY))return deny();
   u.pathname=EMPLOYEE_GATEWAY+u.pathname.slice(1);const url=canonical+u.pathname+u.search;
   return dispatch(new Request(url,{method:request.method,headers:request.headers,...(['GET','HEAD'].includes(request.method)?{}:{body:request.body,duplex:'half'})}));
  },
  // The HTTP listener for this method binds a PRIVATE loopback port only.
  // Original worker route authentication (writer/scoped service) still applies.
  async fetchInternal(request){const u=new URL(request.url);if(u.origin!==canonical||u.pathname.startsWith(EMPLOYEE_GATEWAY))return deny();return dispatch(request);},
  // Invoked by the single VPS service only AFTER the edge scheduler was
  // disabled during the planned cutover; not an independently active timer.
  // Optional artwork readiness can involve a remote request. The scheduled
  // artwork lane refreshes it under its own lease; never gate core cron on it.
  async scheduled(event){if(closed)throw Error('hud_runtime_closed');return application.scheduled(event,env);},
  async close(){closed=true;await Promise.allSettled([...pending]);DB.close();}
 });
}
