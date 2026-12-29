// Import the exact protected D1 SQL snapshot into a NEW candidate file only.
// No source records are printed, no secret is read from an environment, no
// live database is touched or overwritten. The source digest is verified
// before the import. A successful import is not a production cutover.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,openSync,closeSync,unlinkSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function verifyImport({source,target,expectedSha256}){
 if(typeof expectedSha256!=='string'||! /^[a-f0-9]{64}$/.test(expectedSha256)||existsSync(target))throw Error('candidate_target_or_digest_invalid');
 const raw=readFileSync(source),digest=createHash('sha256').update(raw).digest('hex');if(digest!==expectedSha256)throw Error('candidate_export_digest_mismatch');
 let db,success=false;
 // Reserve a candidate path exclusively; never unlink a file another process created.
 closeSync(openSync(target,'wx',0o600));
 try{
  db=new DatabaseSync(target);
  // The approved export is an exact SQL snapshot, not arbitrary user SQL.
  db.exec('PRAGMA foreign_keys=OFF');db.exec(raw.toString('utf8'));db.exec('PRAGMA foreign_keys=ON');
  if(db.prepare('PRAGMA integrity_check').all().some(r=>r.integrity_check!=='ok')||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('candidate_integrity_failed');
  const gate=db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').get();if(!gate||gate.enabled!==0)throw Error('candidate_stop_not_closed');
  const terminalTable=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='hud_public_terminal_tasks_v4'").get()?'hud_public_terminal_tasks_v4':'hud_public_terminal_tasks_v3';
  const activeChecks=[['hud_cloud_workforce_jobs',"state IN ('running','uncertain')"],['hud_hosted_chat_jobs',"state IN ('running','uncertain')"],['hud_native_python_attempts',"state IN ('running','uncertain')"],['hud_github_patch_jobs',"state IN ('running','uncertain')"],[terminalTable,"state IN ('dispatching','submitted','running','uncertain')"],['hud_artwork_runs',"review_state='running'"]];
  for(const [table,predicate] of activeChecks)if(db.prepare('SELECT 1 FROM '+table+' WHERE '+predicate+' LIMIT 1').get())throw Error('candidate_active_or_unknown_lease');
  // Counts are not private row content; return only reviewed aggregate totals.
  const counts={};for(const table of ['hud_cloud_workforce_jobs','hud_hosted_chat_jobs','hud_hosted_workforce_usage','hud_project_revisions','hud_project_assignment_links','hud_project_knowledge','hud_native_python_attempts','hud_public_terminal_archives_v3']){
   const listed=db.prepare('SELECT 1 FROM sqlite_schema WHERE type=\'table\' AND name=?').get(table);if(listed)counts[table]=db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;
  }
  if(!Object.hasOwn(counts,'hud_cloud_workforce_jobs')||!Object.hasOwn(counts,'hud_hosted_chat_jobs')||!Object.hasOwn(counts,'hud_hosted_workforce_usage'))throw Error('candidate_schema_incomplete');
  success=true;return {integrity:'ok',stop_closed:true,counts,source_digest_verified:true,production_cutover:false};
 }finally{db?.close();if(!success){for(const file of [target,target+'-wal',target+'-shm',target+'-journal'])if(existsSync(file))unlinkSync(file);}}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{const [source,target,expectedSha256]=process.argv.slice(2);if(!source||!target)throw Error('candidate_arguments_required');console.log(JSON.stringify(verifyImport({source,target,expectedSha256})));}catch(e){console.error(/^candidate_[a-z_]+$/.test(e.message)?e.message:'candidate_import_failed');process.exitCode=1;}}
