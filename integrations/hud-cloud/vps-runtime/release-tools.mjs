import {DatabaseSync,backup} from 'node:sqlite';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const tables=['hud_cloud_workforce_jobs','hud_hosted_workforce_usage','hud_hosted_chat_jobs','hud_project_revisions','hud_project_assignment_links','hud_native_python_attempts'];
const sha=/^[a-f0-9]{40}$/;
const scalar=(db,sql)=>db.prepare(sql).get()?.n;
function integrity(db){if(db.prepare('PRAGMA integrity_check').all().some(r=>r.integrity_check!=='ok')||db.prepare('PRAGMA foreign_key_check').get())throw Error('integrity_failed');}
export async function cloneDatabase(file,target){if(existsSync(target))throw Error('backup_exists');const db=new DatabaseSync(file,{readOnly:true});try{await backup(db,target);}finally{db.close();}}
export function schemaUpdate(file,schema){const db=new DatabaseSync(file);try{
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
 const old=tables.map(t=>scalar(db,'SELECT count(*) n FROM '+t));
 db.exec('BEGIN IMMEDIATE');try{db.exec(readFileSync(schema,'utf8'));integrity(db);if(tables.some((t,i)=>scalar(db,'SELECT count(*) n FROM '+t)<old[i]))throw Error('receipt_loss');db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
 }finally{db.close();}}
export function activeCount(file){const db=new DatabaseSync(file,{readOnly:true});try{
 const terminalTable=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='hud_public_terminal_tasks_v4'").get()?'hud_public_terminal_tasks_v4':'hud_public_terminal_tasks_v3';
 const queries=["SELECT count(*) n FROM hud_cloud_workforce_jobs WHERE state='running'","SELECT count(*) n FROM hud_hosted_chat_jobs WHERE state IN ('running','queued')","SELECT count(*) n FROM hud_native_python_attempts WHERE state='running'","SELECT count(*) n FROM hud_github_patch_jobs WHERE state='running'","SELECT count(*) n FROM "+terminalTable+" WHERE state IN ('dispatching','submitted','running')","SELECT count(*) n FROM hud_artwork_runs WHERE review_state='running'"];
 return queries.reduce((n,q)=>n+scalar(db,q),0);
 }finally{db.close();}}
export async function preflight(root,file,configFile,release){
 if(!sha.test(release))throw Error('release_invalid');
 const {default:application}=await import(pathToFileURL(resolve(root,'integrations/hud-cloud/worker.mjs')));
 const {createVpsHudRuntime}=await import(pathToFileURL(resolve(root,'integrations/hud-cloud/vps-runtime/runtime.mjs')));
 const {createLocalAssets}=await import(pathToFileURL(resolve(root,'integrations/hud-cloud/vps-runtime/local-assets.mjs')));
 const c=JSON.parse(readFileSync(configFile,'utf8')),ASSETS=await createLocalAssets(resolve(root,'dashboard/command-center/native-v8-9'));
 const rt=createVpsHudRuntime({application,environment:{...c,ASSETS,ROVOR_HUD_RELEASE_SHA:release},filename:file,edgeSecret:c.ROVOR_VPS_HUD_EDGE_SECRET});
 try{for(const p of ['/','/api/hud/workforce/status','/api/hud/projects']){const r=await rt.fetchEmployee(new Request('https://employees.rovordigital.com'+p,{headers:{Cookie:'rovor_hud_reader='+c.HUD_READER_TOKEN}}));if(r.status!==200)throw Error('candidate_read_failed');await r.arrayBuffer();}
 const denied=await rt.fetchEmployee(new Request('https://employees.rovordigital.com/api/hud/workforce/status'));if(denied.status!==401)throw Error('candidate_auth_failed');}finally{await rt.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{const [op,...args]=process.argv.slice(2);if(op==='clone')await cloneDatabase(...args);else if(op==='schema')schemaUpdate(...args);else if(op==='active')console.log(activeCount(...args));else if(op==='preflight')await preflight(...args);else throw Error('unknown_operation');}catch{console.error('release_check_failed');process.exitCode=1;}}
