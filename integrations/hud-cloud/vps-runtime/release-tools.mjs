import {DatabaseSync,backup} from 'node:sqlite';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const tables=['hud_cloud_workforce_jobs','hud_hosted_workforce_usage','hud_hosted_chat_jobs','hud_project_revisions','hud_project_assignment_links','hud_native_python_attempts','hud_native_python_requests'];
const sha=/^[a-f0-9]{40}$/;
const scalar=(db,sql)=>db.prepare(sql).get()?.n;
function integrity(db){if(db.prepare('PRAGMA integrity_check').all().some(r=>r.integrity_check!=='ok')||db.prepare('PRAGMA foreign_key_check').get())throw Error('integrity_failed');}
export async function cloneDatabase(file,target){if(existsSync(target))throw Error('backup_exists');const db=new DatabaseSync(file,{readOnly:true});try{await backup(db,target);}finally{db.close();}}
// SQLite cannot alter a CHECK constraint in place. The protected deploy
// already pauses writes, clones the exact live DB, and preflights a snapshot.
// Rebuild only this known table, preserve every column and row, and verify
// all references before committing. No private data leaves the VPS.
const pythonTable='hud_native_python_requests',temporary='hud_native_python_requests_roles_new';
function widenCreativeRoles(db,ddl){
 const old=db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name=?").get(pythonTable)?.sql;
 if(!old||old.includes("'Jane','Jesse','Gale'"))return;
 const expected=ddl.match(/CREATE TABLE IF NOT EXISTS hud_native_python_requests \([\s\S]*?\n\);/);
 if(!expected||!expected[0].includes("'Jane','Jesse','Gale'")||!old.includes("CHECK(employee IN ('Mike','Gus','Hank','Saul','Walter'))"))throw Error('role_schema_not_recognized');
 const columns=db.prepare("PRAGMA table_info(hud_native_python_requests)").all().map(r=>r.name);
 if(columns.join(',')!=='id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at,project_id,project_revision'||db.prepare("SELECT 1 FROM sqlite_schema WHERE tbl_name=? AND type IN ('trigger','index') AND sql IS NOT NULL").get(pythonTable))throw Error('role_schema_not_recognized');
 db.exec(expected[0].replace('CREATE TABLE IF NOT EXISTS '+pythonTable,'CREATE TABLE '+temporary));
 const list=columns.join(',');
 db.exec('INSERT INTO '+temporary+'('+list+') SELECT '+list+' FROM '+pythonTable);
 if(scalar(db,'SELECT count(*) n FROM '+temporary)!==scalar(db,'SELECT count(*) n FROM '+pythonTable)||
  db.prepare('SELECT '+list+' FROM '+pythonTable+' EXCEPT SELECT '+list+' FROM '+temporary+' LIMIT 1').get())throw Error('receipt_loss');
 db.exec('DROP TABLE '+pythonTable+'; ALTER TABLE '+temporary+' RENAME TO '+pythonTable);
}
// Preserve the existing one-shot independent-review recovery receipt while
// admitting a second *definitive* failure reason. Rebuild only the exact
// known child table in the same protected transaction; no new database.
const recoveryTable='hud_source_review_recoveries',recoveryTemp='hud_source_review_recoveries_new';
function widenSourceReviewRecovery(db,ddl){
 const old=db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name=?").get(recoveryTable)?.sql;
 if(!old||old.includes("prior_error_code IN ('invalid_receipt','chat_upstream_failed')"))return;
 const expected=ddl.match(/CREATE TABLE IF NOT EXISTS hud_source_review_recoveries \([\s\S]*?\n\);/);
 const columns=db.prepare('PRAGMA table_info('+recoveryTable+')').all().map(r=>r.name);
 if(!expected||!expected[0].includes("prior_error_code IN ('invalid_receipt','chat_upstream_failed')")||
    !old.includes("CHECK(prior_error_code='invalid_receipt')")||
    columns.join(',')!=='reviewer_id,parent_job_id,parent_output_sha256,prior_lease_digest,prior_finished_at,prior_error_code,recovered_at'||
    db.prepare("SELECT 1 FROM sqlite_schema WHERE tbl_name=? AND type IN ('trigger','index') AND sql IS NOT NULL").get(recoveryTable))throw Error('review_recovery_schema_not_recognized');
 db.exec(expected[0].replace('CREATE TABLE IF NOT EXISTS '+recoveryTable,'CREATE TABLE '+recoveryTemp));
 const list=columns.join(',');
 db.exec('INSERT INTO '+recoveryTemp+'('+list+') SELECT '+list+' FROM '+recoveryTable);
 if(scalar(db,'SELECT count(*) n FROM '+recoveryTemp)!==scalar(db,'SELECT count(*) n FROM '+recoveryTable)||
    db.prepare('SELECT '+list+' FROM '+recoveryTable+' EXCEPT SELECT '+list+' FROM '+recoveryTemp+' LIMIT 1').get())throw Error('receipt_loss');
 db.exec('DROP TABLE '+recoveryTable+'; ALTER TABLE '+recoveryTemp+' RENAME TO '+recoveryTable);
}
// The protected release already owns the write drain, snapshot and SQLite
// transaction. Add only the two compatible cursor fields on that transaction;
// CREATE TABLE IF NOT EXISTS alone cannot upgrade an existing clock.
const discoveryClock='hud_native_discovery_clock';
const discoveryBase=['id INTEGER PRIMARY KEY CHECK(id=1)','started_at INTEGER NOT NULL','finished_at INTEGER','result_state TEXT NOT NULL','discovery_key TEXT'];
const discoveryFields=['last_stale_page','stale_page_count'];
const discoveryColumn=name=>name+" INTEGER CHECK("+name+" IS NULL OR (typeof("+name+")='integer' AND "+name+" BETWEEN 1 AND 125))";
const discoveryDefinition=fields=>'CREATE TABLE '+discoveryClock+'('+[...discoveryBase,...fields.map(discoveryColumn)].join(',')+')';
// Compare the whole known definition rather than PRAGMA type affinity or a
// CHECK substring, which can be absent, incorrect, or hidden in a comment.
// Whitespace is immaterial; preserve case of the string literal 'integer'.
const normalizeDiscoveryDefinition=sql=>sql.replace(/'[^']*'|\s+/g,part=>part.startsWith("'")?part:'').replace(/^CREATETABLEIFNOTEXISTS/,'CREATETABLE').replace(/;$/,'');
function migrateDiscoveryCursor(db,ddl){
 const target=ddl.match(/CREATE TABLE IF NOT EXISTS hud_native_discovery_clock \([\s\S]*?\n\);/)?.[0];
 if(!target){if(ddl.includes(discoveryClock)&&discoveryFields.some(name=>ddl.includes(name)))throw Error('discovery_clock_cursor_schema_not_recognized');return;}
 if(normalizeDiscoveryDefinition(target)===normalizeDiscoveryDefinition(discoveryDefinition([])))return;
 if(normalizeDiscoveryDefinition(target)!==normalizeDiscoveryDefinition(discoveryDefinition(discoveryFields)))throw Error('discovery_clock_cursor_schema_not_recognized');
 const inspect=()=>{
  const actual=db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name=?").get(discoveryClock)?.sql;
  const columns=db.prepare('PRAGMA table_info(hud_native_discovery_clock)').all().map(r=>r.name);
  const fields=columns.slice(discoveryBase.length);
  if(typeof actual!=='string'||fields.some(name=>!discoveryFields.includes(name))||new Set(fields).size!==fields.length||
    normalizeDiscoveryDefinition(actual)!==normalizeDiscoveryDefinition(discoveryDefinition(fields)))throw Error('discovery_clock_cursor_schema_not_recognized');
  for(const name of fields)if(db.prepare('SELECT 1 FROM '+discoveryClock+' WHERE '+name+" IS NOT NULL AND (typeof("+name+")<>'integer' OR "+name+' NOT BETWEEN 1 AND 125)').get())throw Error('discovery_clock_cursor_values_invalid');
  return fields;
 };
 const fields=inspect();
 const projection=['id','started_at','finished_at','result_state','discovery_key',...fields].join(',');
 const before=db.prepare('SELECT '+projection+' FROM '+discoveryClock).all();
 for(const name of discoveryFields)if(!fields.includes(name))db.exec('ALTER TABLE '+discoveryClock+' ADD COLUMN '+discoveryColumn(name));
 if(inspect().length!==discoveryFields.length||JSON.stringify(db.prepare('SELECT '+projection+' FROM '+discoveryClock).all())!==JSON.stringify(before))throw Error('discovery_clock_cursor_receipt_loss');
}
export function schemaUpdate(file,schema){const db=new DatabaseSync(file);try{
 const ddl=readFileSync(schema,'utf8');
 const oldSql=db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name=?").get(pythonTable)?.sql;
 db.exec('PRAGMA foreign_keys='+((oldSql&&!oldSql.includes("'Jane','Jesse','Gale'"))?'OFF':'ON')+'; PRAGMA busy_timeout=5000');
 const old=tables.map(t=>scalar(db,'SELECT count(*) n FROM '+t));
 db.exec('BEGIN IMMEDIATE');try{widenCreativeRoles(db,ddl);widenSourceReviewRecovery(db,ddl);db.exec(ddl);migrateDiscoveryCursor(db,ddl);integrity(db);if(tables.some((t,i)=>scalar(db,'SELECT count(*) n FROM '+t)<old[i]))throw Error('receipt_loss');db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
 db.exec('PRAGMA foreign_keys=ON');integrity(db);
 }finally{db.close();}}
export function activeCount(file){const db=new DatabaseSync(file,{readOnly:true});try{
 const terminalTable=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='hud_public_terminal_tasks_v4'").get()?'hud_public_terminal_tasks_v4':'hud_public_terminal_tasks_v3';
 const queries=["SELECT count(*) n FROM hud_cloud_workforce_jobs WHERE state='running'","SELECT count(*) n FROM hud_hosted_chat_jobs WHERE state IN ('running','queued')","SELECT count(*) n FROM hud_native_python_effective_attempts WHERE state='running'","SELECT count(*) n FROM hud_github_patch_jobs WHERE state='running'","SELECT count(*) n FROM "+terminalTable+" WHERE state IN ('dispatching','submitted','running')","SELECT count(*) n FROM hud_artwork_runs WHERE review_state='running'"];
 // The same worker can be rendering a private audio/video job. Do not
 // stop it during a protected release while its exact lease is still valid.
 // Tables may not yet exist when this check runs before an additive migration.
 const now=Date.now();
 for(const table of ['hud_native_voice_jobs','hud_project_muxed_media','hud_project_graphics_media','hud_commercial_requests']){
  if(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table))
   queries.push("SELECT count(*) n FROM "+table+" WHERE state='running' AND expires_at>"+now);
 }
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
