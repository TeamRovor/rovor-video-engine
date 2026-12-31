// Local D1-compatible binding for the existing HUD worker. The authoritative
// database is on the VPS; application code still uses prepared statements.
// This is not a network SQL endpoint, and it never silently creates a new DB.
import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';

export function openHudDatabase(filename,{initialize=false}={}){
 if(typeof filename!=='string'||!filename||(!initialize&&!existsSync(filename)))throw Error('hud_database_missing');
 const db=new DatabaseSync(filename);
 try{
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  if(!initialize){
   const present=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name IN ('hud_cloud_workforce_control','hud_cloud_workforce_jobs','hud_hosted_chat_jobs')").all();
   if(present.length!==3||!db.prepare('SELECT id FROM hud_cloud_workforce_control WHERE id=1').get())throw Error('hud_database_import_unverified');
  }
 }catch(e){db.close();throw e;}
 return adaptSQLite(db);
}

// SQLite executes synchronous prepared statements within one process. Batch
// is one real transaction: no awaits between statements, which preserves
// changes() predicates and prevents competing HTTP requests from interleaving.
// Independent statements yield first so a maintenance burst cannot pin the
// single VPS event loop through an entire request.
const yieldEventLoop=()=>new Promise(resolve=>setImmediate(resolve));
export function adaptSQLite(db){
 const own=new WeakMap();
 const clock=()=>performance.now();
 const paramsOf=params=>params.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):ArrayBuffer.isView(v)&&!(v instanceof Uint8Array)?new Uint8Array(v.buffer,v.byteOffset,v.byteLength):typeof v==='boolean'?Number(v):v);
 const runPrepared=(entry)=>{
  const start=clock(),stmt=db.prepare(entry.sql),params=paramsOf(entry.params);
  const hasRows=stmt.columns().length!==0;
  let rows=[],changes=0,last=0;
  if(hasRows){
   rows=stmt.all(...params);
   // The current worker only relies on mutation changes from non-returning
   // statements. RETURNING is supported as well, without replaying a write.
   if(/^\s*(?:INSERT|UPDATE|DELETE|REPLACE)\b/i.test(entry.sql)){
    const n=db.prepare('SELECT changes() AS n,last_insert_rowid() AS id').get();changes=n.n;last=n.id;
   }
  }else{const r=stmt.run(...params);changes=Number(r.changes);last=Number(r.lastInsertRowid);}
  return {success:true,results:rows,meta:{duration:clock()-start,changes,last_row_id:last,changed_db:changes>0}};
 };
 const prepare=(sql,params=[])=>{
  if(typeof sql!=='string'||!sql.trim())throw Error('hud_sql_required');
  const entry={sql,params};
  const stmt={
   bind(...values){return prepare(sql,values);},
   async first(column){await yieldEventLoop();const row=runPrepared(entry).results[0]??null;if(row===null||column===undefined)return row;if(!Object.hasOwn(row,column))throw Error('hud_sql_column_missing');return row[column];},
   async all(){await yieldEventLoop();return runPrepared(entry);},
   async run(){await yieldEventLoop();return runPrepared(entry);}
  };
  own.set(stmt,entry);return stmt;
 };
 return Object.freeze({
  prepare,
  async batch(statements){
   if(!Array.isArray(statements)||statements.some(s=>!own.has(s)))throw Error('hud_sql_foreign_statement');
   if(!statements.length)return [];
   db.exec('BEGIN IMMEDIATE');
   try{const result=statements.map(s=>runPrepared(own.get(s)));db.exec('COMMIT');return result;}
   catch(e){db.exec('ROLLBACK');throw e;}
  },
  // Reviewed schema/import only; do not expose this through any HTTP handler.
  exec(sql){db.exec(sql);},
  close(){db.close();}
 });
}
