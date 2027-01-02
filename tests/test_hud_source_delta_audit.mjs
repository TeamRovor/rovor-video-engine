import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {sourceDeltaCatchupPaths,sourceDeltaClaimBlocks,standingSourceSessionHashes,mergeAutomaticStandingRules,maintainRepositoryStandingProduct,maintainDirectHudRequests,queueDirectHudRepair,repositorySourcePath,registeredFindingOutcomes,standingFindingOutcomeEvidence} from '../integrations/hud-cloud/github-patch-gateway.mjs';
import * as hosted from '../integrations/hud-cloud/hosted-workforce.mjs';
import {readFileSync} from 'node:fs';
import {auditChangedCreativeSources,SOURCE_DELTA_AUDIT_PATHS,sourceDeltaStandingRules} from '../integrations/hud-cloud/source-delta-audit.mjs';
const COMMIT='f1f17900e3be35e5c1f45afe98c716fd615989dd';
// Immutable reviewed guard fixtures retained even after production repairs.
const fixtures=Object.freeze({
  "tools/rovor_marketing_audio.py": "\"\"\"Reviewed fixture for exact old guard.\"\"\"\nfrom pathlib import Path\ndef main():\n p=argparse.ArgumentParser(description=\"ROVOR original sample-free music and effects\")\n p.add_argument(\"--output\",type=Path,required=True);p.add_argument(\"--seed\",type=int,default=42)\n p.add_argument(\"--style\",choices=STYLES,default=\"studio\");p.add_argument(\"--seconds\",type=float,default=10)\n p.add_argument(\"--mp3\",action=\"store_true\")\n a=p.parse_args()\n if not 0<=a.seed<2**32 or not math.isfinite(a.seconds) or not 3<=a.seconds<=60:raise SystemExit(\"Use a 32-bit unsigned seed and 3\u201360-second clip\")\n out=a.output;out.mkdir(parents=True,exist_ok=True)\n names=[\"ROVOR-Original-Backdrop.wav\",\"ROVOR-Scout-SFX.wav\",\"ROVOR-Scout-Original-Mix.wav\",\"audio-manifest.json\"]+[\"ROVOR-SFX-\"+k+\".wav\" for k in (\"whoosh\",\"sparkle\",\"impact\",\"click\",\"rise\")]\n if a.mp3:names.append(\"ROVOR-Original-Backdrop.mp3\")\n if any((out/n).exists() for n in names):raise SystemExit(\"Refusing to overwrite existing audio output\")\n if a.mp3 and not shutil.which(\"ffmpeg\"):raise SystemExit(\"MP3 export requires FFmpeg\")\n rng=np.random.default_rng(a.seed)\n music=wave_write(out/names[0],build_bed(a.style,a.seconds,rng),.70)\nif __name__==\"__main__\":main()\n",
  "tools/rovor_marketing_studio.py": "\"\"\"Reviewed fixture for exact old guard.\"\"\"\nfrom pathlib import Path\nmarker=\"\"\"fixture SVG body\"\"\"\ndef main():\n p=argparse.ArgumentParser(description=\"ROVOR offline marketing studio\")\n p.add_argument(\"--brief\",type=Path,default=ROOT/\"rovor-marketing-brief.json\")\n p.add_argument(\"--output\",type=Path)\n p.add_argument(\"--motion\",action=\"store_true\")\n p.add_argument(\"--editable-only\",action=\"store_true\")\n p.add_argument(\"--audio-seed\",type=int,default=42)\n p.add_argument(\"--audio-style\",choices=[\"studio\",\"ambient\",\"cinematic\",\"upbeat\"],default=\"studio\")\n p.add_argument(\"--doctor\",action=\"store_true\")\n args=p.parse_args()\n if args.doctor:\n  print(json.dumps(doctor(),indent=2));return\n if args.output is None:raise SystemExit(\"Provide a fresh --output directory\")\n if args.editable_only and args.motion:raise SystemExit(\"Motion requires the full renderer\")\n required=([] if args.editable_only else [\"inkscape\"])+([\"ffmpeg\",\"ffprobe\"] if args.motion else [])\n if any(not shutil.which(c) for c in required):raise SystemExit(\"Required creative tool missing: \"+\", \".join(c for c in required if not shutil.which(c)))\n b=load_brief(args.brief);out=args.output.resolve()\n if out.exists() and any(out.iterdir()):raise SystemExit(\"Refusing to overwrite a nonempty campaign directory\")\n out.mkdir(parents=True,exist_ok=True)\n for fmt,size in FORMATS.items():\n  if args.editable_only:\n   (out/f\"ROVOR-{fmt}.svg\").write_text(svg_for(b,fmt));continue\nif __name__==\"__main__\":main()\n",
  "tools/build_rovor_2d_scout.py": "\"\"\"Reviewed fixture for exact old guard.\"\"\"\nout=Path(sys.argv[sys.argv.index(\"--\")+1])\nscene['ROVOR proof']='Original hand-drawn vector character; 11 editable Grease Pencil parts, independent motion controls; no external assets or audio.'\nout.mkdir(parents=True,exist_ok=True)\nif (out/'ROVOR-Studio-Scout-2D.blend').exists() or (out/'scout-poster.png').exists():raise SystemExit('Use a fresh output directory')\nscene.frame_set(1);scene.render.filepath='//frames/scout_'\nbpy.ops.wm.save_as_mainfile(filepath=str(out/'ROVOR-Studio-Scout-2D.blend'))\nscene.frame_set(32);scene.render.filepath=str(out/'scout-poster.png');bpy.ops.render.render(write_still=True)\n"
});
const sha=(algorithm,text)=>createHash(algorithm).update(text).digest('hex');
const blob=content=>sha('sha1',`blob ${Buffer.byteLength(content)}\0${content}`);
const file=(path,content=fixtures[path],extra={})=>({path,content,blob_sha:blob(content),mode:'100644',...extra});
const run=files=>auditChangedCreativeSources({commit:COMMIT,files});
const fixed={
 'tools/rovor_marketing_audio.py':text=>text.replace('(out/n).exists() for n','((out/n).exists() or (out/n).is_symlink()) for n'),
 'tools/rovor_marketing_studio.py':text=>text.replace('if out.exists() and any(out.iterdir()):raise', 'if args.output.is_symlink() or (out.exists() and any(out.iterdir())):raise'),
 'tools/build_rovor_2d_scout.py':text=>text.replace("(out/'ROVOR-Studio-Scout-2D.blend').exists() or (out/'scout-poster.png').exists()", "(out/'ROVOR-Studio-Scout-2D.blend').exists() or (out/'ROVOR-Studio-Scout-2D.blend').is_symlink() or (out/'scout-poster.png').exists() or (out/'scout-poster.png').is_symlink()")
};
const knownMainBlobs={
 'tools/rovor_marketing_audio.py':'0b2598d3a72e82e598881d356eb5468acc79de69',
 'tools/rovor_marketing_studio.py':'fc234005afc0c8a1e17187ed5584a2cd7d327bce',
 'tools/build_rovor_2d_scout.py':'1d846443d3ec578afaf16b45c07c90665eaf836e'
};

test('exact reviewed old guards produce only deterministic bound source evidence',async()=>{
 const files=SOURCE_DELTA_AUDIT_PATHS.map(path=>file(path));
 const candidates=await run(files);
 assert.equal(candidates.length,3);assert.deepEqual(await run([...files].reverse()),candidates);
 for(const c of candidates){
  const f=files.find(x=>x.path===c.path);
  assert.equal(c.base_commit,COMMIT);assert.equal(c.blob_sha,f.blob_sha);
  assert.equal(c.before,f.content.split('\n')[c.start_line-1]);assert.equal(c.start_line,c.end_line);
  assert.equal(c.snippet_sha256,sha('sha256',c.before));
  assert.equal(c.candidate_fingerprint,sha('sha256',JSON.stringify([c.source_type,c.path,c.rule_id,c.blob_sha])));
  assert.equal(c.defect_fingerprint,sha('sha256',JSON.stringify([c.source_type,c.path,c.rule_id,c.before])));
  assert.match(c.objective,/symlink/);assert.match(c.acceptance_check,/before/);
  assert(!Object.hasOwn(c,'content'));assert(!Object.hasOwn(c,'inference_used'));
 }
 assert.equal(new Set(candidates.map(c=>c.defect_fingerprint)).size,3);
 assert.equal(candidates.find(c=>c.path.endsWith('marketing_audio.py')).legacy_rule_id,'standing-product-marketing-audio-output-link-v1');
});

test('audit exact checkout source; a changed or fixed future file never reuses an old blob',async()=>{
 const files=SOURCE_DELTA_AUDIT_PATHS.map(path=>file(path,readFileSync(new URL('../'+path,import.meta.url),'utf8')));
 const candidates=await run(files);
 for(const f of files){
  const c=candidates.find(x=>x.path===f.path);
  // Main's exact reviewed source is a required positive. Future source
  // revisions may legitimately repair or change the guard and return nothing.
  if(f.blob_sha===knownMainBlobs[f.path])assert(c,`missing exact reviewed candidate ${f.path}`);
  if(c){assert.equal(c.blob_sha,f.blob_sha);assert.equal(c.before,f.content.split('\n')[c.start_line-1]);}
 }
});

test('unrelated line shifts change target fingerprint but retain stable defect identity',async()=>{
 const path=SOURCE_DELTA_AUDIT_PATHS[0],original=file(path),changed=file(path,'# harmless unrelated annotation\n'+original.content,{previous_blob_sha:original.blob_sha});
 const [a]=await run([original]);const [b]=await auditChangedCreativeSources({commit:'d'.repeat(40),files:[changed]});
 assert.equal(a.defect_fingerprint,b.defect_fingerprint);assert.notEqual(a.candidate_fingerprint,b.candidate_fingerprint);
 assert.equal(b.start_line,a.start_line+1);assert.equal(b.before,a.before);assert.equal(b.objective,a.objective);
 const [same]=await auditChangedCreativeSources({commit:'e'.repeat(40),files:[original]});
 assert.equal(same.candidate_fingerprint,a.candidate_fingerprint);
});

test('all three fixed guard forms and unfamiliar surrounding source fail closed',async()=>{
 for(const path of SOURCE_DELTA_AUDIT_PATHS){
  const original=fixtures[path],after=fixed[path](original);assert.notEqual(after,original);
  assert.deepEqual(await run([file(path,after)]),[]);
  const [c]=await run([file(path)]);const altered=original.replace(c.before,c.before+' # unknown adjustment');
  assert.deepEqual(await run([file(path,altered)]),[]);
  assert.deepEqual(await run([file(path,original+'\n'+c.before+'\n')]),[]);
  assert.deepEqual(await run([file(path,'"""\n'+original+'\n"""')]),[]);
  assert.deepEqual(await run([file(path,'# unknown alternate lexists policy\n'+original)]),[]);
 }
});

test('missing, stale, mismatched, duplicate, nonregular or unsupported evidence cannot generate candidate',async()=>{
 const path=SOURCE_DELTA_AUDIT_PATHS[0],original=file(path);
 for(const data of [null,undefined,[],{}, {commit:'not-sha',files:[original]}, {commit:COMMIT,files:null}])assert.deepEqual(await auditChangedCreativeSources(data),[]);
 for(const records of [[{...original,blob_sha:'a'.repeat(40)}],[{...original,blob_sha:undefined}],[{...original,content:undefined}],[{...original,mode:'120000'}],[{...original,previous_blob_sha:original.blob_sha}],[{...original,previous_blob_sha:'unknown'}],[original,original],[{...original,path:'tools/other.py'}],[file(path,'x'.repeat(65537))],Array(13).fill(original)])assert.deepEqual(await run(records),[]);
 const [positive]=await run([original,{...original,path:'private/logs.txt'}]);assert.equal(positive.path,path);
});


test('standing descriptors share the curated durable session identity but are not intake evidence',async()=>{
 const rules=sourceDeltaStandingRules(),candidates=await run(SOURCE_DELTA_AUDIT_PATHS.map(path=>file(path)));
 assert(Object.isFrozen(rules));assert.equal(rules.length,3);
 for(const rule of rules){
  assert(Object.isFrozen(rule));const c=candidates.find(c=>c.path===rule.path);
  assert.equal(rule.find,c.before);assert.equal(rule.expectedBefore,c.before);assert.equal(rule.id,c.standing_rule_id);
  assert.equal(rule.objective,c.objective);assert.equal(rule.acceptance_check,c.acceptance_check);
  assert.equal(rule.id,c.legacy_rule_id||'reviewed-product-finding-v1:'+JSON.stringify([c.path,c.before]));
 }
 const studio=rules.find(r=>r.path.endsWith('marketing_studio.py'));
 assert.equal(studio.find,' if out.exists() and any(out.iterdir()):raise SystemExit("Refusing to overwrite a nonempty campaign directory")');
 assert.match(studio.objective,/args\.output\.is_symlink\(\) or \(out\.exists\(\) and any\(out\.iterdir\(\)\)\)/);
 assert.deepEqual(await run(rules),[],'fixed descriptors alone cannot become intake evidence');
});


const NOW=Date.now(),STUDIO='tools/rovor_marketing_studio.py',SCOUT='tools/build_rovor_2d_scout.py';
const makeCatchup=(changes=[STUDIO],extra={})=>({head_sha:COMMIT,recent_commit_shas:[COMMIT,'a'.repeat(40)],changed_paths:changes,scanned_commit_count:2,changed_paths_truncated:false,...extra});
const catchupRow=(snapshot=makeCatchup(),observed_at=NOW,state='ready')=>({state,observed_at,snapshot:JSON.stringify(snapshot)});
const clearClaims=JSON.stringify({version:1,tasks:[{status:'ready',scopes:[STUDIO]}]});

test('real catch-up metadata admits only approved changed paths in the fresh exact HEAD window',()=>{
 const s=makeCatchup([STUDIO,'tools/other.py',SCOUT]);
 assert.deepEqual(sourceDeltaCatchupPaths(catchupRow(s),NOW,COMMIT),[STUDIO,SCOUT]);
 assert.deepEqual(sourceDeltaCatchupPaths(catchupRow(s,NOW-900000),NOW,COMMIT),[STUDIO,SCOUT]);
 for(const row of [null,catchupRow(s,NOW-900001),catchupRow(s,NOW+1),catchupRow(s,NOW,'read_unavailable'),catchupRow({...s,head_sha:'b'.repeat(40)}),catchupRow({...s,recent_commit_shas:[COMMIT,COMMIT]}),catchupRow({...s,recent_commit_shas:Array(5).fill(COMMIT)}),catchupRow({...s,scanned_commit_count:4}),catchupRow({...s,changed_paths_truncated:'yes'}),catchupRow({...s,changed_paths:[STUDIO,STUDIO]}),catchupRow({...s,changed_paths:[STUDIO,'../private']}),catchupRow({...s,changed_paths:[STUDIO,...Array.from({length:24},(_,i)=>'tools/other'+i+'.py')]}),{state:'ready',observed_at:NOW,snapshot:'not json'}])assert.deepEqual(sourceDeltaCatchupPaths(row,NOW,COMMIT),[]);
 assert.deepEqual(sourceDeltaCatchupPaths(catchupRow(s),NOW,'f'.repeat(40)),[]);
});

test('exact canonical claims blob rejects overlapping active or blocked paths, not released scopes',async()=>{
 const content=JSON.stringify({version:1,tasks:[{status:'active',scopes:[STUDIO]},{status:'blocked',scopes:[SCOUT]},{status:'done',scopes:[SOURCE_DELTA_AUDIT_PATHS[0]]},{status:'ready',scopes:['tools']},{status:'active',scopes:['subsystem:unrelated']}]});
 assert.deepEqual(await sourceDeltaClaimBlocks(content,blob(content)),[SCOUT,STUDIO]);
 const parent=JSON.stringify({version:1,tasks:[{status:'active',scopes:['tools']}]});
 assert.deepEqual(await sourceDeltaClaimBlocks(parent,blob(parent)),[...SOURCE_DELTA_AUDIT_PATHS].sort());
 assert.deepEqual(await sourceDeltaClaimBlocks(clearClaims,blob(clearClaims)),[]);
 assert.equal(await sourceDeltaClaimBlocks(content,'a'.repeat(40)),null);
 for(const data of [{version:2,tasks:[]},{version:1,tasks:[]},{version:1,tasks:[{status:'unknown',scopes:[STUDIO]}]},{version:1,tasks:[{status:'active',scopes:['../tools']}]},{version:1,tasks:[{status:'active',scopes:['/tools']}]},{version:1,tasks:[{status:'active',scopes:['tools/']}]},{version:1,tasks:[{status:'active',scopes:['subsystem:bad/path']}]},{version:1,tasks:[{status:'active',scopes:[]}]}]){
  const raw=JSON.stringify(data);assert.equal(await sourceDeltaClaimBlocks(raw,blob(raw)),null);
 }
 const actual=readFileSync(new URL('../coordination/tasks.json',import.meta.url),'utf8');
 const expected=SOURCE_DELTA_AUDIT_PATHS.filter(path=>JSON.parse(actual).tasks.some(t=>['active','blocked'].includes(t.status)&&t.scopes.some(scope=>!scope.startsWith('subsystem:')&&(scope===path||path.startsWith(scope+'/')||scope.startsWith(path+'/'))))).sort();
 assert.deepEqual(await sourceDeltaClaimBlocks(actual,blob(actual)),expected);
});

test('delta session hashes join durable standing membership and admission logic cannot edit the audit itself',async()=>{
 const sessions=await standingSourceSessionHashes();
 assert.equal(new Set(sessions).size,sessions.length);
 for(const rule of sourceDeltaStandingRules())assert(sessions.includes(sha('sha256',rule.id)));
 assert.equal(repositorySourcePath('integrations/hud-cloud/source-delta-audit.mjs'),false);
});

const testKey=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'});
async function gatewayFixture({seedAllCurated=true}={}){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){const stmt=sqlite.prepare(sql);let args=[];const b={bind(...values){args=values;return b;},first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:stmt.run(...args).changes}})};return b;},async batch(statements){sqlite.exec('BEGIN');try{const rows=[];for(const stmt of statements)rows.push(await stmt.run());sqlite.exec('COMMIT');return rows;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const code={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:'code-fixture',connection_key_marker_sha256:sha('sha256','code-fixture'),hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
 const env={DB,HUD_READER_TOKEN:'r'.repeat(40),HUD_WRITER_TOKEN:'w'.repeat(40),ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',ROVOR_GITHUB_APP_PRIVATE_KEY:testKey,ROVOR_GITHUB_PATCH_ENABLED:'true',ROVOR_GITHUB_PATCH_PATHS:JSON.stringify(['dashboard/command-center/native-v8-9/hud-mobile.css']),ROVOR_GITHUB_REPO_WIDE:'true',ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([code])};
 sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','f'.repeat(64),NOW,NOW,'fixture-key');
 sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(COMMIT,NOW-1000,NOW+3600000);
 sqlite.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,?,?,?)').run(NOW+60000,NOW,JSON.stringify([code.route]));
 const insert=sqlite.prepare('INSERT INTO hud_direct_source_requests(id,session_sha256,request_text,target,series_approved_at,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?)');
 const studio=sourceDeltaStandingRules().find(r=>r.path===STUDIO),scout=sourceDeltaStandingRules().find(r=>r.path===SCOUT),deltaSessions=[studio,scout].map(r=>sha('sha256',r.id));
 if(seedAllCurated)for(const session of await standingSourceSessionHashes())if(!deltaSessions.includes(session))insert.run(sha('sha256','old:'+session),session,'Historical fixed source','repository_source_v1',NOW-100000,NOW-100000,NOW-1,'expired');
 const seedCatchup=(row=catchupRow())=>sqlite.prepare('INSERT OR REPLACE INTO hud_native_repo_catchup VALUES(1,?,?,?,?)').run(NOW,row.observed_at,row.state,row.snapshot);
 const seedRequest=(rule,state='expired')=>{const session=sha('sha256',rule.id),line=fixtures[rule.path].split('\n').indexOf(rule.find)+1;insert.run(sha('sha256','delta:'+session),session,'Fix repository file '+rule.path+':'+line+': '+rule.objective,'repository_source_v1',NOW-1000,NOW-500,NOW+3600000,state);};
 return {env,sqlite,studio,scout,seedCatchup,seedRequest,deltaRows:()=>sqlite.prepare('SELECT * FROM hud_direct_source_requests WHERE session_sha256 IN (?,?)').all(...deltaSessions)};
}
function mockDeltaGitHub({content=fixtures[STUDIO],claims=clearClaims,head=COMMIT}={}){
 const sourceSha=blob(content),claimsSha=blob(claims),tree='6'.repeat(40),calls=[];
 const payload=(text,sha)=>({sha,encoding:'base64',content:Buffer.from(text).toString('base64'),size:Buffer.byteLength(text)});
 const send=async(url,init)=>{
  calls.push({url,method:init.method});assert.equal(init.redirect,'manual');
  if(url.endsWith('/access_tokens'))return Response.json({token:'fixture-read-token-123456789',expires_at:new Date(NOW+3600000).toISOString(),permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read',metadata:'read'}},{status:201});
  assert.equal(init.method,'GET');const api='https://api.github.com/repos/TeamRovor/rovor-video-engine';assert(url.startsWith(api));
  const route=url.slice(api.length);
  if(route==='')return Response.json({full_name:'TeamRovor/rovor-video-engine',private:false,visibility:'public'});
  if(route==='/git/ref/heads/main')return Response.json({object:{sha:head}});
  if(route==='/git/commits/'+head)return Response.json({sha:head,tree:{sha:tree}});
  if(route==='/git/trees/'+tree+'?recursive=1')return Response.json({sha:tree,truncated:false,tree:[{path:STUDIO,type:'blob',mode:'100644',sha:sourceSha},{path:'coordination/tasks.json',type:'blob',mode:'100644',sha:claimsSha}]});
  if(route==='/git/blobs/'+sourceSha)return Response.json(payload(content,sourceSha));
  if(route==='/git/blobs/'+claimsSha)return Response.json(payload(claims,claimsSha));
  throw Error('unexpected route '+route);
 };
 return {send,calls,sourceSha,claimsSha};
}

test('forged delta-only descriptors cannot become new intake, even with valid source hash',async()=>{
 const f=await gatewayFixture();try{
  const [candidate]=await run([file(STUDIO)]),request={confirm:'assign_public_hud_source_v1',text:'Fix repository file '+STUDIO+':'+candidate.start_line+': '+f.studio.objective};
  const deny=()=>{throw Error('must not access network');};
  const reply=await queueDirectHudRepair(f.env,request,sha('sha256',f.studio.id),NOW,deny,{baseCommit:COMMIT},true,candidate);
  assert.equal(reply.status,409);assert.equal(reply.body.error,'patch_source_scope_invalid');assert.equal(f.deltaRows().length,0);
  assert.equal((await queueDirectHudRepair(f.env,request,sha('sha256',f.studio.id),NOW,deny,null,true)).status,409);
 }finally{f.sqlite.close();}
});

assert.equal(typeof hosted.hostedStandingCodeAvailability,'function','protected integration requires actual shared capability helper');
test('actual standing scanner admits exact independently reproduced seed even without recent delta; claimed/fixed/STOP skip and no replay',async()=>{
 for(const scenario of ['fresh','stale','head','claimed','fixed','attempted','stop']){
  const f=await gatewayFixture();try{
   // Only the studio seed is unattempted in this fixture. The Scout seed
   // is independent and remains represented by its historical session.
   f.seedRequest(f.scout);
   f.seedCatchup(catchupRow(makeCatchup(),scenario==='stale'?NOW-900001:NOW));
   if(scenario==='attempted')f.seedRequest(f.studio);
   if(scenario==='stop')f.sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
   const mock=mockDeltaGitHub({head:scenario==='head'?'b'.repeat(40):COMMIT,claims:scenario==='claimed'?JSON.stringify({version:1,tasks:[{status:'active',scopes:[STUDIO]}]}):clearClaims,content:scenario==='fixed'?fixed[STUDIO](fixtures[STUDIO]):fixtures[STUDIO]});
   const result=await maintainRepositoryStandingProduct(f.env,NOW,mock.send);
   const studioRows=()=>f.deltaRows().filter(row=>row.session_sha256===sha('sha256',f.studio.id));
   if(['fresh','stale','head'].includes(scenario)){
    assert.equal(result?.status,202,scenario);assert.equal(studioRows().length,1);assert.equal(studioRows()[0].state,'queued');
    const pin=f.sqlite.prepare('SELECT path,blob_sha,snippet FROM hud_github_patch_task_sources WHERE job_id=?').get(studioRows()[0].job_id);assert.deepEqual({...pin},{path:STUDIO,blob_sha:mock.sourceSha,snippet:f.studio.find});
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
    const before=mock.calls.length;assert.equal(await maintainRepositoryStandingProduct(f.env,NOW+1,mock.send),null);assert.equal(mock.calls.length,before);
   }else{
    assert.equal(result,null,scenario);assert.equal(studioRows().length,scenario==='attempted'?1:0,scenario);
    if(['attempted','stop'].includes(scenario))assert.equal(mock.calls.length,0,scenario);
    if(scenario==='claimed')assert(!mock.calls.some(c=>c.url.endsWith('/git/blobs/'+mock.sourceSha)),scenario);
   }
  }finally{f.sqlite.close();}
 }
});

test('actual waiting delta re-audits full current bytes and claims rather than old catchup or old anchor',async()=>{
 for(const scenario of ['fixed','claimed']){
  const f=await gatewayFixture();try{
   f.seedRequest(f.studio,'waiting');f.seedCatchup(catchupRow(makeCatchup(),NOW-900001));
   const mock=mockDeltaGitHub({claims:scenario==='claimed'?JSON.stringify({version:1,tasks:[{status:'blocked',scopes:[STUDIO]}]}):clearClaims,content:scenario==='fixed'?fixed[STUDIO](fixtures[STUDIO]):fixtures[STUDIO]});
   const result=await maintainDirectHudRequests(f.env,NOW,mock.send);
   assert.equal(result.status,409);assert.equal(result.body.error,scenario==='fixed'?'patch_source_scope_invalid':'patch_task_duplicate_or_queue_busy');
   assert.equal(f.deltaRows()[0].state,scenario==='fixed'?'blocked':'waiting');
   assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
  }finally{f.sqlite.close();}
 }
});


test('later curated duplicate cannot replace historic protected delta objective or create a second session',()=>{
 const delta=sourceDeltaStandingRules(),audio=delta.find(r=>r.legacy_rule_id||r.id==='standing-product-marketing-audio-output-link-v1'),studio=delta.find(r=>r.path===STUDIO),scout=delta.find(r=>r.path===SCOUT);
 const oldObjective=studio.objective,curatedAudio={...audio,objective:'curated audio remains authoritative'},curatedStudio={...studio,objective:'different later curated wording'},unrelated={id:'unrelated-curated-rule',path:'tools/other.py',objective:'unrelated objective'};
 const merged=mergeAutomaticStandingRules([unrelated,curatedStudio,curatedAudio,curatedStudio]);
 assert.deepEqual(merged.map(r=>r.id),[unrelated.id,studio.id,audio.id,scout.id]);
 assert.equal(merged[1],studio,'exact historical delta descriptor retains its curated position');
 assert.equal(merged[1].objective,oldObjective);assert.equal(merged[1].expectedBefore,studio.expectedBefore);
 assert.equal(merged[2],curatedAudio,'legacy audio remains ordinary curated');
 assert.equal(new Set(merged.map(r=>sha('sha256',r.id))).size,merged.length);
});


test('private standing outcome projection includes only fixed delta findings and no source or session material',async()=>{
 const f=await gatewayFixture({seedAllCurated:false});try{
  f.seedRequest(f.studio,'waiting');f.seedRequest(f.scout,'blocked');
  const rows=await registeredFindingOutcomes(f.env.DB);
  const studio=rows.find(x=>x.check===f.studio.check),scout=rows.find(x=>x.check===f.scout.check);
  assert.equal(studio?.state,'waiting');assert.equal(scout?.state,'blocked');
  assert.deepEqual(standingFindingOutcomeEvidence(rows),rows);
  assert.equal(standingFindingOutcomeEvidence([{...studio,check:'untrusted-github-text'}]),null);
  const encoded=JSON.stringify(rows);
  assert(!encoded.includes(f.studio.objective));assert(!encoded.includes(sha('sha256',f.studio.id)));assert(!encoded.includes('request_text'));
 }finally{f.sqlite.close();}
});
