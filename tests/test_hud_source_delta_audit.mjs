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
 assert(Object.isFrozen(rules));assert.equal(rules.length,5);
 for(const rule of rules){
  assert(Object.isFrozen(rule));const c=candidates.find(c=>c.standing_rule_id===rule.id);
  if(!c){assert.match(rule.check,/^(marketing-audio|scout-2d)-output-directory-link-v1$/);continue;}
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
async function gatewayFixture({seedAllCurated=true,rootOnly=false}={}){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){const stmt=sqlite.prepare(sql);let args=[];const b={bind(...values){args=values;return b;},first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:stmt.run(...args).changes}})};return b;},async batch(statements){sqlite.exec('BEGIN');try{const rows=[];for(const stmt of statements)rows.push(await stmt.run());sqlite.exec('COMMIT');return rows;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const code={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:'code-fixture',connection_key_marker_sha256:sha('sha256','code-fixture'),hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
 const env={DB,HUD_READER_TOKEN:'r'.repeat(40),HUD_WRITER_TOKEN:'w'.repeat(40),ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',ROVOR_GITHUB_APP_PRIVATE_KEY:testKey,ROVOR_GITHUB_PATCH_ENABLED:'true',ROVOR_GITHUB_PATCH_PATHS:JSON.stringify(['dashboard/command-center/native-v8-9/hud-mobile.css']),ROVOR_GITHUB_REPO_WIDE:'true',ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([code])};
 sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','f'.repeat(64),NOW,NOW,'fixture-key');
 sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(COMMIT,NOW-1000,NOW+3600000);
 sqlite.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,?,?,?)').run(NOW+60000,NOW,JSON.stringify([code.route]));
 const insert=sqlite.prepare('INSERT INTO hud_direct_source_requests(id,session_sha256,request_text,target,series_approved_at,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?)');
 const studio=sourceDeltaStandingRules().find(r=>r.path===STUDIO),scout=sourceDeltaStandingRules().find(r=>r.path===SCOUT),deltaSessions=(rootOnly?sourceDeltaStandingRules().filter(r=>['marketing-audio-output-directory-link-v1','scout-2d-output-directory-link-v1'].includes(r.check)):[studio,scout]).map(r=>sha('sha256',r.id));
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
   const result=await maintainDirectHudRequests(f.env,NOW,mock.send,()=>NOW);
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
 assert.deepEqual(merged.map(r=>r.id),[unrelated.id,studio.id,audio.id,scout.id,...delta.filter(r=>['marketing-audio-output-directory-link-v1','scout-2d-output-directory-link-v1'].includes(r.check)).map(r=>r.id)]);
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

const AUDIO='tools/rovor_marketing_audio.py';
const rootRules=()=>sourceDeltaStandingRules().filter(r=>['marketing-audio-output-directory-link-v1','scout-2d-output-directory-link-v1'].includes(r.check));
// Exact immutable reviewed public blobs; retain positive coverage after the
// workforce fixes either source. They are read as text only, never executed.
const rootFixtures=Object.freeze({
 [AUDIO]:Buffer.from('IiIiUk9WT1IgcHJvY2VkdXJhbCBhdWRpbyBzdHVkaW86IG9yaWdpbmFsIGluc3RydW1lbnRhbCBiZWRzIGFuZCBzb3VuZAplZmZlY3RzIGdlbmVyYXRlZCBlbnRpcmVseSBmcm9tIG9zY2lsbGF0b3IvZW52ZWxvcGUvbm9pc2Ugc3ludGhlc2lzLgpObyBzYW1wbGVzLCBleGlzdGluZyByZWNvcmRpbmdzLCB0cmFpbmVkIG1vZGVsLCBuZXR3b3JrIG9yIHB1Ymxpc2hpbmcuIiIiCmltcG9ydCBhcmdwYXJzZSwgaGFzaGxpYiwganNvbiwgbWF0aCwgc2h1dGlsLCBzdWJwcm9jZXNzLCB3YXZlCmZyb20gcGF0aGxpYiBpbXBvcnQgUGF0aAppbXBvcnQgbnVtcHkgYXMgbnAKZnJvbSBzY2lweS5zaWduYWwgaW1wb3J0IGJ1dHRlciwgc29zZmlsdAoKU1I9NDgwMDAKU1RZTEVTPXsKICJzdHVkaW8iOnsiYnBtIjo5NiwicGFkIjouMDM2LCJwbHVjayI6LjA2NSwia2ljayI6LjA4LCJ0aWNrIjouMDMyLCJiYXNzIjouMDksImRlY2F5IjouMjYsImludGVydmFscyI6WzAsMiw0LDYsNyw5LDExXSwicm9vdHMiOlswLDUsMiw0XX0sCiAiYW1iaWVudCI6eyJicG0iOjc2LCJwYWQiOi4wNjYsInBsdWNrIjouMDM0LCJraWNrIjouMCwidGljayI6LjAsImJhc3MiOi4wMjUsImRlY2F5IjouNTgsImludGVydmFscyI6WzAsMiwzLDUsNyw4LDEwXSwicm9vdHMiOlswLDMsNSwyXX0sCiAiY2luZW1hdGljIjp7ImJwbSI6ODIsInBhZCI6LjA1MiwicGx1Y2siOi4wNDMsImtpY2siOi4wNTUsInRpY2siOi4wMTIsImJhc3MiOi4xMiwiZGVjYXkiOi4zNCwiaW50ZXJ2YWxzIjpbMCwyLDMsNSw3LDgsMTFdLCJyb290cyI6WzAsNSwzLDRdfSwKICJ1cGJlYXQiOnsiYnBtIjoxMTgsInBhZCI6LjAyNiwicGx1Y2siOi4wNjksImtpY2siOi4xNSwidGljayI6LjA1NCwiYmFzcyI6LjEwLCJkZWNheSI6LjE2LCJpbnRlcnZhbHMiOlswLDIsNCw1LDcsOSwxMV0sInJvb3RzIjpbMCw0LDUsMV19LAp9CmRlZiB0dmVjKGQpOnJldHVybiBucC5hcmFuZ2Uocm91bmQoZCpTUiksZHR5cGU9bnAuZmxvYXQ2NCkvU1IKZGVmIG5vdGUobik6cmV0dXJuIDQ0MCoyKiooKG4tNjkpLzEyKQpkZWYgc29mdGVudih0LGEsZGVjYXkpOnJldHVybiBucC5taW5pbXVtKHQvYSwxKSpucC5leHAoLXQvZGVjYXkpCmRlZiBwdXQoYXJyLHgsc3RhcnQscGFuPTAsZ2Fpbj0xKToKIGk9cm91bmQoc3RhcnQqU1IpO249bWluKGxlbih4KSxsZW4oYXJyKS1pKQogaWYgbjw9MDpyZXR1cm4KIGFycltpOmkrbiwwXSs9eFs6bl0qZ2FpbipucC5zcXJ0KCgxLXBhbikqLjUpO2FycltpOmkrbiwxXSs9eFs6bl0qZ2FpbipucC5zcXJ0KCgxK3BhbikqLjUpCmRlZiB0b25lKG4sZCxhPS4wMTIsZGVjYXk9LjM1LHRpbWJyZT0ncGx1Y2snKToKIHQ9dHZlYyhkKTsgZj1ub3RlKG4pO3BoPTIqbnAucGkqZip0CiBpZiB0aW1icmU9PSdwYWQnOgogIGU9bnAubWluaW11bSh0Ly4zMCwxKSpucC5taW5pbXVtKG5wLm1heGltdW0oMCxkLXQpLy40MiwxKQogIHg9KG5wLnNpbihwaCkrLjE5Km5wLnNpbigyKnBoKSsuMDcqbnAuc2luKDMqcGgpKy4xMypucC5zaW4ocGgqMS4wMDMpKSplLzEuMzkKIGVsc2U6CiAgeD0obnAuc2luKHBoKSsuMjQqbnAuc2luKDIqcGgpKm5wLmV4cCgtdC8uMDg1KSsuMTEqbnAuc2luKDMqcGgpKm5wLmV4cCgtdC8uMDQ1KSkqc29mdGVudih0LGEsZGVjYXkpCiByZXR1cm4geApkZWYgYmFuZG5vaXNlKHJuZyxkLGxvdyxoaWdoKToKIHg9cm5nLnN0YW5kYXJkX25vcm1hbChyb3VuZChkKlNSKSk7cz1idXR0ZXIoMixbbG93LGhpZ2hdLGJ0eXBlPSJiYW5kcGFzcyIsZnM9U1Isb3V0cHV0PSJzb3MiKQogeD1zb3NmaWx0KHMseCk7cmV0dXJuIHgvbWF4KG5wLm1heChucC5hYnMoeCkpLC4wMDEpCmRlZiBub3JtYWwoYSxwZWFrKToKIHA9bnAubWF4KG5wLmFicyhhKSk7cmV0dXJuIGEqKHBlYWsvbWF4KHAsMWUtMTApKQpkZWYgd2F2ZV93cml0ZShwYXRoLGEscGVhaz0uODUpOgogeD1ub3JtYWwoYSxwZWFrKQogd2l0aCB3YXZlLm9wZW4oc3RyKHBhdGgpLCJ3YiIpIGFzIHc6dy5zZXRuY2hhbm5lbHMoMik7dy5zZXRzYW1wd2lkdGgoMik7dy5zZXRmcmFtZXJhdGUoU1IpO3cud3JpdGVmcmFtZXMobnAuaW50MTYobnAuY2xpcCh4LC0xLDEpKjMyNzY3KS50b2J5dGVzKCkpCiByZXR1cm4geApkZWYgZGVsYXl3YXNoKHgsYW1vdW50PS4xMik6CiB5PXguY29weSgpCiBmb3IgZGVsYXksZ2FpbiBpbiAoKC4xNzMsYW1vdW50KSwoLjI5MyxhbW91bnQqLjU4KSwoLjQzMSxhbW91bnQqLjMpKToKICBrPXJvdW5kKGRlbGF5KlNSKQogIGlmIGxlbih4KT5rOnlbazpdKz14Wzotayw6Oi0xXSpnYWluCiByZXR1cm4geQpkZWYgYnVpbGRfYmVkKHN0eWxlLHNlY29uZHMscm5nKToKIHNwZWM9U1RZTEVTW3N0eWxlXTtiZWF0PTYwL3NwZWNbImJwbSJdO2Jhcj00KmJlYXQ7bXVzaWM9bnAuemVyb3MoKHJvdW5kKHNlY29uZHMqU1IpLDIpKQogaW50ZXJ2YWxzPXNwZWNbImludGVydmFscyJdO3RvbmljPTUwK2ludChybmcuaW50ZWdlcnMoLTMsNCkpCiBkZWYgZGVncmVlKGQpOnJldHVybiB0b25pYytpbnRlcnZhbHNbZCU3XSsxMiooZC8vNykKIHJvb3RzPWxpc3Qoc3BlY1sicm9vdHMiXSk7c3RlcHM9bWF0aC5jZWlsKHNlY29uZHMvYmFyKQogZm9yIGIgaW4gcmFuZ2Uoc3RlcHMpOgogIHN0YXJ0PWIqYmFyO3Jvb3Q9cm9vdHNbYiVsZW4ocm9vdHMpXQogIGlmIGI+PWxlbihyb290cykgYW5kIHJuZy5yYW5kb20oKTwuMzQ6cm9vdD0ocm9vdCtpbnQocm5nLmludGVnZXJzKDEsNCkpKSU3CiAgY2hvcmQ9W2RlZ3JlZShyb290K2spIGZvciBrIGluICgwLDIsNCw2LDgpXQogIGZvciBqLG4gaW4gZW51bWVyYXRlKGNob3JkKToKICAgcHV0KG11c2ljLHRvbmUobixiYXIrLjE1LHRpbWJyZT0icGFkIiksc3RhcnQsWy0uMzAsLjIwLC0uNDUsLjQwLDBdW2pdLHNwZWNbInBhZCJdKQogIGZvciBvZmYsdm9sIGluIFsoMCwxKSwoMiwuNjApXToKICAgcHV0KG11c2ljLHRvbmUoY2hvcmRbMF0tMTIsYmVhdCoxLjI1LC4wMiwuNDUpLHN0YXJ0K29mZipiZWF0LDAsc3BlY1siYmFzcyJdKnZvbCkKICBpZiBzdHlsZT09ImFtYmllbnQiOnBvc2l0aW9ucz1bLjYsMi4zNV0KICBlbGlmIHN0eWxlPT0idXBiZWF0Ijpwb3NpdGlvbnM9Wy4xMCwuNTMsMS4xMiwxLjY2LDIuMTIsMi42MSwzLjE0LDMuNjRdCiAgZWxpZiBzdHlsZT09ImNpbmVtYXRpYyI6cG9zaXRpb25zPVsuMjAsMS42NSwyLjU4LDMuMzVdCiAgZWxzZTpwb3NpdGlvbnM9Wy4yMCwuOTIsMS43MywyLjQ4LDMuMzRdCiAgZm9yIGssb2ZmIGluIGVudW1lcmF0ZShwb3NpdGlvbnMpOgogICBuPWNob3JkWyhrKjIrYitpbnQocm5nLmludGVnZXJzKDAsMikpKSVsZW4oY2hvcmQpXSsxMgogICBwdXQobXVzaWMsdG9uZShuLG1pbihiZWF0KjEuNiwuNzIpLC4wMDcsc3BlY1siZGVjYXkiXSksc3RhcnQrb2ZmKmJlYXQsWy0uMzUsLjIzLC0uMSwuMzBdW2slNF0sc3BlY1sicGx1Y2siXSooLjgyKy4yNypybmcucmFuZG9tKCkpKQogIGZvciBvZmYgaW4gKFswLDEsMiwzXSBpZiBzdHlsZT09InVwYmVhdCIgZWxzZSBbMCwyXSk6CiAgIGlmIG5vdCBzcGVjWyJraWNrIl06Y29udGludWUKICAgdD10dmVjKC4yMyk7ZnJlcT01MCs2NSpucC5leHAoLXQvLjAzMikKICAga2ljaz1ucC5zaW4oMipucC5waSpucC5jdW1zdW0oZnJlcSkvU1IpKm5wLmV4cCgtdC8uMDU1KQogICBwdXQobXVzaWMsa2ljayxzdGFydCtvZmYqYmVhdCwwLHNwZWNbImtpY2siXSkKICBmb3Igb2ZmIGluICguNSwxLjUsMi41LDMuNSk6CiAgIGlmIG5vdCBzcGVjWyJ0aWNrIl06Y29udGludWUKICAgdD10dmVjKC4wOCk7aGF0PWJhbmRub2lzZShybmcsLjA4LDU1MDAsMTEwMDApKm5wLmV4cCgtdC8uMDI0KQogICBwdXQobXVzaWMsaGF0LHN0YXJ0K29mZipiZWF0LC4yNCxzcGVjWyJ0aWNrIl0qKC40NSsuNTIqcm5nLnJhbmRvbSgpKSkKIG11c2ljPWRlbGF5d2FzaChtdXNpYywuMTYgaWYgc3R5bGU9PSJhbWJpZW50IiBlbHNlIC4xMCkKIGZhZGU9bWluKHJvdW5kKC4yOCpTUiksbGVuKG11c2ljKS8vNCkKIG11c2ljWzpmYWRlXSo9bnAubGluc3BhY2UoMCwxLGZhZGUpWzosTm9uZV07bXVzaWNbLWZhZGU6XSo9bnAubGluc3BhY2UoMSwwLGZhZGUpWzosTm9uZV0KIHJldHVybiBtdXNpYwpkZWYgZWZmZWN0KHJuZyxraW5kKToKIGQ9eyJ3aG9vc2giOi43NSwic3BhcmtsZSI6MS4wNSwiaW1wYWN0IjouNzUsImNsaWNrIjouMTQsInJpc2UiOjEuNH1ba2luZF0KIGE9bnAuemVyb3MoKHJvdW5kKGQqU1IpLDIpKTt0PXR2ZWMoZCkKIGlmIGtpbmQ9PSJ3aG9vc2giOgogIHg9YmFuZG5vaXNlKHJuZyxkLDMyMCw0MjAwKSpucC5zaW4obnAucGkqdC9kKSoqMS41CiAgZj0xODArNzgwKm5wLnNpbihucC5waSp0LygyKmQpKTtwdXQoYSx4Ki43MCtucC5zaW4oMipucC5waSpucC5jdW1zdW0oZikvU1IpKi4xOCpucC5zaW4obnAucGkqdC9kKSwwLC4xMikKIGVsaWYga2luZD09InNwYXJrbGUiOgogIGZvciBvZmYsbiBpbiBbKDAsODEpLCguMDksODYpLCguMTgsOTApLCguMzUsODQpXToKICAgcHV0KGEsdG9uZShuLC42NSwuMDA2LC4xNCksb2ZmLC0uMzUrLjY1Km9mZi9kLC43KQogIGE9ZGVsYXl3YXNoKGEsLjE0KQogZWxpZiBraW5kPT0iaW1wYWN0IjoKICBmPTQyKzEwMCpucC5leHAoLXQvLjAzNSk7eD1ucC5zaW4oMipucC5waSpucC5jdW1zdW0oZikvU1IpKm5wLmV4cCgtdC8uMTUpCiAgcHV0KGEseCwwLDAsLjc1KTtwdXQoYSxiYW5kbm9pc2Uocm5nLGQsMjIwLDM2MDApKm5wLmV4cCgtdC8uMDk1KSwwLC4xMywuMjQpCiBlbGlmIGtpbmQ9PSJjbGljayI6CiAgZj02NjArNDAwKm5wLmV4cCgtdC8uMDIpO3B1dChhLG5wLnNpbigyKm5wLnBpKm5wLmN1bXN1bShmKS9TUikqbnAuZXhwKC10Ly4wMjIpLDAsMCwuNzApCiAgcHV0KGEsYmFuZG5vaXNlKHJuZyxkLDI0MDAsNzAwMCkqbnAuZXhwKC10Ly4wMDYpLDAsLjEsLjI1KQogZWxzZToKICBmPTIxMCpucC5leHAobnAubG9nKDk1MC8yMTApKnQvZCk7ZT1ucC5zaW4obnAucGkqdC8oMipkKSkqKjI7ZW5kPW5wLm1pbmltdW0oKGQtdCkvLjEwLDEpCiAgcHV0KGEsKG5wLnNpbigyKm5wLnBpKm5wLmN1bXN1bShmKS9TUikqLjY1K2JhbmRub2lzZShybmcsZCwxMTAwLDY1MDApKi4zNSkqZSplbmQsMCwuMTUpCiByZXR1cm4gYQpkZWYgbWFpbigpOgogcD1hcmdwYXJzZS5Bcmd1bWVudFBhcnNlcihkZXNjcmlwdGlvbj0iUk9WT1Igb3JpZ2luYWwgc2FtcGxlLWZyZWUgbXVzaWMgYW5kIGVmZmVjdHMiKQogcC5hZGRfYXJndW1lbnQoIi0tb3V0cHV0Iix0eXBlPVBhdGgscmVxdWlyZWQ9VHJ1ZSk7cC5hZGRfYXJndW1lbnQoIi0tc2VlZCIsdHlwZT1pbnQsZGVmYXVsdD00MikKIHAuYWRkX2FyZ3VtZW50KCItLXN0eWxlIixjaG9pY2VzPVNUWUxFUyxkZWZhdWx0PSJzdHVkaW8iKTtwLmFkZF9hcmd1bWVudCgiLS1zZWNvbmRzIix0eXBlPWZsb2F0LGRlZmF1bHQ9MTApCiBwLmFkZF9hcmd1bWVudCgiLS1tcDMiLGFjdGlvbj0ic3RvcmVfdHJ1ZSIpCiBhPXAucGFyc2VfYXJncygpCiBpZiBub3QgMDw9YS5zZWVkPDIqKjMyIG9yIG5vdCBtYXRoLmlzZmluaXRlKGEuc2Vjb25kcykgb3Igbm90IDM8PWEuc2Vjb25kczw9NjA6cmFpc2UgU3lzdGVtRXhpdCgiVXNlIGEgMzItYml0IHVuc2lnbmVkIHNlZWQgYW5kIDPigJM2MC1zZWNvbmQgY2xpcCIpCiBvdXQ9YS5vdXRwdXQ7b3V0Lm1rZGlyKHBhcmVudHM9VHJ1ZSxleGlzdF9vaz1UcnVlKQogbmFtZXM9WyJST1ZPUi1PcmlnaW5hbC1CYWNrZHJvcC53YXYiLCJST1ZPUi1TY291dC1TRlgud2F2IiwiUk9WT1ItU2NvdXQtT3JpZ2luYWwtTWl4LndhdiIsImF1ZGlvLW1hbmlmZXN0Lmpzb24iXStbIlJPVk9SLVNGWC0iK2srIi53YXYiIGZvciBrIGluICgid2hvb3NoIiwic3BhcmtsZSIsImltcGFjdCIsImNsaWNrIiwicmlzZSIpXQogaWYgYS5tcDM6bmFtZXMuYXBwZW5kKCJST1ZPUi1PcmlnaW5hbC1CYWNrZHJvcC5tcDMiKQogaWYgYW55KChvdXQvbikuZXhpc3RzKCkgb3IgKG91dC9uKS5pc19zeW1saW5rKCkgZm9yIG4gaW4gbmFtZXMpOnJhaXNlIFN5c3RlbUV4aXQoIlJlZnVzaW5nIHRvIG92ZXJ3cml0ZSBleGlzdGluZyBhdWRpbyBvdXRwdXQiKQogaWYgYS5tcDMgYW5kIG5vdCBzaHV0aWwud2hpY2goImZmbXBlZyIpOnJhaXNlIFN5c3RlbUV4aXQoIk1QMyBleHBvcnQgcmVxdWlyZXMgRkZtcGVnIikKIHJuZz1ucC5yYW5kb20uZGVmYXVsdF9ybmcoYS5zZWVkKQogbXVzaWM9d2F2ZV93cml0ZShvdXQvbmFtZXNbMF0sYnVpbGRfYmVkKGEuc3R5bGUsYS5zZWNvbmRzLHJuZyksLjcwKQogZWZmZWN0cz17azp3YXZlX3dyaXRlKG91dC8oIlJPVk9SLVNGWC0iK2srIi53YXYiKSxlZmZlY3Qocm5nLGspLC41OCkgZm9yIGsgaW4gKCJ3aG9vc2giLCJzcGFya2xlIiwiaW1wYWN0IiwiY2xpY2siLCJyaXNlIil9CiBzZng9bnAuemVyb3MoKDMqU1IsMikpCiBmb3IgayxzdGFydCxnYWluIGluIFsoIndob29zaCIsLjU0LC40OCksKCJzcGFya2xlIiwxLjAsLjQyKSwoImNsaWNrIiwuNjIsLjI1KSwoIndob29zaCIsMS43MCwuMjQpXToKICB2PWVmZmVjdHNba107aT1yb3VuZChzdGFydCpTUik7bj1taW4obGVuKHYpLGxlbihzZngpLWkpO3NmeFtpOmkrbl0rPXZbOm5dKmdhaW4KIHNmeD13YXZlX3dyaXRlKG91dC8iUk9WT1ItU2NvdXQtU0ZYLndhdiIsc2Z4LC41NCkKIG1peD1tdXNpY1s6bGVuKHNmeCldKi43MitzZngqLjcwO2ZhZGU9cm91bmQoLjE0KlNSKTttaXhbLWZhZGU6XSo9bnAubGluc3BhY2UoMSwwLGZhZGUpWzosTm9uZV0KIHdhdmVfd3JpdGUob3V0LyJST1ZPUi1TY291dC1PcmlnaW5hbC1NaXgud2F2IixtaXgsLjg1KQogaWYgYS5tcDM6c3VicHJvY2Vzcy5ydW4oWyJmZm1wZWciLCItdiIsImVycm9yIiwiLWkiLHN0cihvdXQvbmFtZXNbMF0pLCItYzphIiwibGlibXAzbGFtZSIsIi1iOmEiLCIxOTJrIixzdHIob3V0LyJST1ZPUi1PcmlnaW5hbC1CYWNrZHJvcC5tcDMiKV0sY2hlY2s9VHJ1ZSkKIGRlZiBkaWdlc3QocCk6cmV0dXJuIGhhc2hsaWIuc2hhMjU2KHAucmVhZF9ieXRlcygpKS5oZXhkaWdlc3QoKQogbWFuaWZlc3Q9eyJzb3VyY2UiOiJvcmlnaW5hbCBvc2NpbGxhdG9yL25vaXNlIHN5bnRoZXNpcyIsICJnZW5lcmF0b3Jfc2hhMjU2IjpkaWdlc3QoUGF0aChfX2ZpbGVfXykpLCJzdHlsZSI6YS5zdHlsZSwic2VlZCI6YS5zZWVkLCJkdXJhdGlvbl9zZWNvbmRzIjphLnNlY29uZHMsInNhbXBsZV9yYXRlIjpTUiwiY2hhbm5lbHMiOjIsImltcG9ydGVkX3JlY29yZGluZ3MiOkZhbHNlLCJpbmZlcmVuY2VfdXNlZCI6RmFsc2UsInB1YmxpY2F0aW9uIjpGYWxzZSwiZmlsZXMiOlt7Im5hbWUiOm4sImJ5dGVzIjoob3V0L24pLnN0YXQoKS5zdF9zaXplLCJzaGEyNTYiOmRpZ2VzdChvdXQvbil9IGZvciBuIGluIG5hbWVzIGlmIG4hPSJhdWRpby1tYW5pZmVzdC5qc29uIl19CiAob3V0LyJhdWRpby1tYW5pZmVzdC5qc29uIikud3JpdGVfdGV4dChqc29uLmR1bXBzKG1hbmlmZXN0LGluZGVudD0yKSsiXG4iKQogcHJpbnQoanNvbi5kdW1wcyh7InN0YXRlIjoiY29tcGxldGUiLCJzdHlsZSI6YS5zdHlsZSwic2Vjb25kcyI6YS5zZWNvbmRzLCJmaWxlcyI6bGVuKG1hbmlmZXN0WyJmaWxlcyJdKX0pKQppZiBfX25hbWVfXz09Il9fbWFpbl9fIjptYWluKCkK','base64').toString('utf8'),
 [SCOUT]:Buffer.from('IiIiT3JpZ2luYWwgMkQgY2hhcmFjdGVyIHNob3QuIEdyZWFzZSBQZW5jaWwgdmVjdG9ycyBhbmQgaW5kZXBlbmRlbnRseSBhbmltYXRlZApwYXJ0cywgbm8gZXh0ZXJuYWwgYXJ0d29yaywgYXVkaW8sIGZvbnRzIG9yIG5ldHdvcmsuIEJsZW5kZXIgNC4zKy4iIiIKaW1wb3J0IGJweSwgbWF0aCwgc3lzCmZyb20gcGF0aGxpYiBpbXBvcnQgUGF0aApmcm9tIG1hdGh1dGlscyBpbXBvcnQgVmVjdG9yCm91dD1QYXRoKHN5cy5hcmd2W3N5cy5hcmd2LmluZGV4KCItLSIpKzFdKQpicHkub3BzLm9iamVjdC5zZWxlY3RfYWxsKGFjdGlvbj0nU0VMRUNUJyk7YnB5Lm9wcy5vYmplY3QuZGVsZXRlKHVzZV9nbG9iYWw9RmFsc2UpCnNjZW5lPWJweS5jb250ZXh0LnNjZW5lCnNjZW5lLnJlbmRlci5lbmdpbmU9J0JMRU5ERVJfRUVWRUVfTkVYVCcKc2NlbmUucmVuZGVyLnJlc29sdXRpb25feD02NDA7c2NlbmUucmVuZGVyLnJlc29sdXRpb25feT02NDA7c2NlbmUucmVuZGVyLnJlc29sdXRpb25fcGVyY2VudGFnZT0xMDAKc2NlbmUucmVuZGVyLmZwcz0yNDtzY2VuZS5mcmFtZV9zdGFydD0xO3NjZW5lLmZyYW1lX2VuZD03MgpzY2VuZS5yZW5kZXIuaW1hZ2Vfc2V0dGluZ3MuZmlsZV9mb3JtYXQ9J1BORyc7c2NlbmUucmVuZGVyLmltYWdlX3NldHRpbmdzLmNvbG9yX21vZGU9J1JHQkEnCnNjZW5lLnJlbmRlci5maWxtX3RyYW5zcGFyZW50PUZhbHNlO3NjZW5lLnZpZXdfc2V0dGluZ3Mudmlld190cmFuc2Zvcm09J1N0YW5kYXJkJwpzY2VuZS53b3JsZC5jb2xvcj0oMC4wMSwwLjAyLDAuMDMpCmRlZiBjb2xvcihoKToKIGg9aC5zdHJpcCgnIycpO3Y9W2ludChoW2k6aSsyXSwxNikvMjU1IGZvciBpIGluICgwLDIsNCldCiByZXR1cm4gdHVwbGUoeC8xMi45MiBpZiB4PD0wLjA0MDQ1IGVsc2UgKCh4KzAuMDU1KS8xLjA1NSkqKjIuNCBmb3IgeCBpbiB2KSsoMSwpCkM9eydpbmsnOicxNzI2M0EnLCduYXZ5JzonMTQyNjNEJywnYmx1ZSc6JzI0NUJDRScsJ2N5YW4nOic2QkUwRDUnLCdjcmVhbSc6J0Y1RUJERCcsJ3NhbmQnOidGOEMzNkInLCdwZWFjaCc6J0U3OEM2MScsJ3doaXRlJzonRkZGRkZGJywnc29mdCc6J0NCRDJEOScsJ2RlZXAnOicwQjE0MjQnLCdzbGF0ZSc6JzQ1NjA3QScsJ3J1c3QnOidBRTRCMzgnLCdnb2xkJzonRkZDOTVFJ30KbWF0cz17fQpkZWYgbWF0ZXJpYWwoZmlsbD1Ob25lLHN0cm9rZT1Ob25lKToKIGtleT0oZmlsbCxzdHJva2UpCiBpZiBrZXkgbm90IGluIG1hdHM6CiAgbT1icHkuZGF0YS5tYXRlcmlhbHMubmV3KChmaWxsIG9yICdubyBmaWxsJykrJyAvICcrKHN0cm9rZSBvciAnbm8gbGluZScpKTticHkuZGF0YS5tYXRlcmlhbHMuY3JlYXRlX2dwZW5jaWxfZGF0YShtKQogIGdwPW0uZ3JlYXNlX3BlbmNpbDtncC5zaG93X2ZpbGw9ZmlsbCBpcyBub3QgTm9uZTtncC5zaG93X3N0cm9rZT1zdHJva2UgaXMgbm90IE5vbmUKICBpZiBmaWxsOmdwLmZpbGxfY29sb3I9Y29sb3IoQy5nZXQoZmlsbCxmaWxsKSkKICBpZiBzdHJva2U6Z3AuY29sb3I9Y29sb3IoQy5nZXQoc3Ryb2tlLHN0cm9rZSkpCiAgbWF0c1trZXldPW0KIHJldHVybiBtYXRzW2tleV0KZGVmIGFyYyhjeCxjeSxyeCxyeSxhLGIsbj0xMik6CiByZXR1cm4gWyhjeCtyeCptYXRoLmNvcyhtYXRoLnJhZGlhbnMoYSsoYi1hKSppL24pKSxjeStyeSptYXRoLnNpbihtYXRoLnJhZGlhbnMoYSsoYi1hKSppL24pKSkgZm9yIGkgaW4gcmFuZ2UobisxKV0KZGVmIGVsbGlwc2UoY3gsY3kscngscnksbj02NCk6cmV0dXJuIFsoY3grcngqbWF0aC5jb3MoaSoyKm1hdGgucGkvbiksY3krcnkqbWF0aC5zaW4oaSoyKm1hdGgucGkvbikpIGZvciBpIGluIHJhbmdlKG4pXQpkZWYgcnIoeDEseTEseDIseTIscik6CiByZXR1cm4gYXJjKHgyLXIseTItcixyLHIsMCw5MCkrYXJjKHgxK3IseTItcixyLHIsOTAsMTgwKSthcmMoeDErcix5MStyLHIsciwxODAsMjcwKSthcmMoeDItcix5MStyLHIsciwyNzAsMzYwKQpkZWYgc3RhcihjeCxjeSxyLGlubmVyPU5vbmUsbj00KToKIGlubmVyPWlubmVyIG9yIHIqLjI4CiByZXR1cm4gWyhjeCsociBpZiBpJTI9PTAgZWxzZSBpbm5lcikqbWF0aC5jb3MobWF0aC5waS8yK2kqbWF0aC5waS9uKSxjeSsociBpZiBpJTI9PTAgZWxzZSBpbm5lcikqbWF0aC5zaW4obWF0aC5waS8yK2kqbWF0aC5waS9uKSkgZm9yIGkgaW4gcmFuZ2UobioyKV0KZGVmIHNoYXBlKHBvaW50cyxmaWxsLHN0cm9rZT0naW5rJyxyYWQ9LjAzNCk6cmV0dXJuIChwb2ludHMsZmlsbCxzdHJva2UscmFkLFRydWUpCmRlZiBsaW5lKHBvaW50cyxzdHJva2U9J2luaycscmFkPS4wMjcpOnJldHVybiAocG9pbnRzLE5vbmUsc3Ryb2tlLHJhZCxGYWxzZSkKZGVmIGdwX29iaihuYW1lLHNoYXBlcyx6LGxvYz0oMCwwKSxwYXJlbnQ9Tm9uZSk6CiBjb2xsZWN0aW9uPWdldGF0dHIoYnB5LmRhdGEsImdyZWFzZV9wZW5jaWxzX3YzIixicHkuZGF0YS5ncmVhc2VfcGVuY2lscykKIGdwPWNvbGxlY3Rpb24ubmV3KG5hbWUpO29iPWJweS5kYXRhLm9iamVjdHMubmV3KG5hbWUsZ3ApO3NjZW5lLmNvbGxlY3Rpb24ub2JqZWN0cy5saW5rKG9iKQogb2IubG9jYXRpb249KGxvY1swXSxsb2NbMV0seikKIGlmIHBhcmVudDpvYi5wYXJlbnQ9cGFyZW50CiBsYXk9Z3AubGF5ZXJzLm5ldyhuYW1lLHNldF9hY3RpdmU9VHJ1ZSk7bGF5LnVzZV9saWdodHM9RmFsc2UKIGQ9bGF5LmZyYW1lcy5uZXcoMSkuZHJhd2luZwogIyBEcmF3IGVhY2ggdmVjdG9yIHBhdGggYXMgb25lIGVkaXRhYmxlIHN0cm9rZS4KIGQuYWRkX3N0cm9rZXMoW2xlbihwKSBmb3IgcCwqXyBpbiBzaGFwZXNdKQogZm9yIGksKHBvaW50cyxmaWxsLHN0cm9rZSxyYWRpdXMsY3ljbGljKSBpbiBlbnVtZXJhdGUoc2hhcGVzKToKICBtYXQ9bWF0ZXJpYWwoZmlsbCxzdHJva2UpO2lkeD1uZXh0KChpIGZvciBpLG0gaW4gZW51bWVyYXRlKGdwLm1hdGVyaWFscykgaWYgbT09bWF0KSxOb25lKQogIGlmIGlkeCBpcyBOb25lOmdwLm1hdGVyaWFscy5hcHBlbmQobWF0KTtpZHg9bGVuKGdwLm1hdGVyaWFscyktMQogIHM9ZC5zdHJva2VzW2ldO3MubWF0ZXJpYWxfaW5kZXg9aWR4O3MuY3ljbGljPWN5Y2xpYztzLmZpbGxfb3BhY2l0eT0xLjAKICBmb3IgcHQsKHgseSkgaW4gemlwKHMucG9pbnRzLHBvaW50cyk6cHQucG9zaXRpb249KHgseSwwKTtwdC5yYWRpdXM9cmFkaXVzO3B0Lm9wYWNpdHk9MQogZC50YWdfcG9zaXRpb25zX2NoYW5nZWQoKQogcmV0dXJuIG9iCmRlZiBlbXB0eShuYW1lLGxvYz0oMCwwLDApKToKIG89YnB5LmRhdGEub2JqZWN0cy5uZXcobmFtZSxOb25lKTtzY2VuZS5jb2xsZWN0aW9uLm9iamVjdHMubGluayhvKTtvLmxvY2F0aW9uPWxvYztvLmVtcHR5X2Rpc3BsYXlfdHlwZT0nUExBSU5fQVhFUyc7cmV0dXJuIG8KIyBBIGNvbXBsZXRlIHJlc3RyYWluZWQgaWxsdXN0cmF0ZWQgc3RhZ2Ugd2l0aCBhIHNvZnQgY2lyY3VsYXIgaGFsbyBhbmQgZ3JvdW5kLgpiZz1ncF9vYmooJzAxIC8gYmFja2Ryb3AnLCBbc2hhcGUoWygtNywtNyksKDcsLTcpLCg3LDcpLCgtNyw3KV0sJ25hdnknLE5vbmUpLHNoYXBlKGVsbGlwc2UoMCwuMzUsMy4zNSwzLjM1KSwnc2FuZCcsTm9uZSksc2hhcGUoZWxsaXBzZSgwLC0yLjYyLDIuNzgsLjQ0KSwnc2xhdGUnLE5vbmUpLGxpbmUoWygtMy44LC0yLjk1KSwoMy44LC0yLjk1KV0sJ3NsYXRlJywuMDE4KSwgbGluZShhcmMoMCwuMzUsMy41MywzLjUzLDI1LDEwNiwzNSksJ2N5YW4nLC4wMTQpLGxpbmUoYXJjKDAsLjM1LDMuNTMsMy41MywxNzAsMjMzLDMwKSwnY3JlYW0nLC4wMTYpXSwtMSkKcm9vdD1lbXB0eSgnU0NPVVQgLyBhbmltYXRlZCBjaGFyYWN0ZXIgcm9vdCcpCiMgRmVldCBhbmQgYm9vdHMuCmdwX29iaignMDIgLyBib290cycsIFtzaGFwZShycigtMS4xNSwtMi41NywtLjE0LC0xLjY2LC4zNSksJ2NyZWFtJyksc2hhcGUocnIoLjE0LC0yLjU3LDEuMTUsLTEuNjYsLjM1KSwnY3JlYW0nKSxsaW5lKFsoLTEuMDQsLTIuMjgpLCgtLjI2LC0yLjI4KV0sJ2luaycpLGxpbmUoWyguMjYsLTIuMjgpLCgxLjA0LC0yLjI4KV0sJ2luaycpLHNoYXBlKHJyKC0uOSwtMi4wMiwtLjM4LC0xLjg1LC4wOCksJ2JsdWUnLE5vbmUpLHNoYXBlKHJyKC4zOCwtMi4wMiwuOSwtMS44NSwuMDgpLCdibHVlJyxOb25lKV0sLjAxLHBhcmVudD1yb290KQojIEZhciBhcm0gZml4ZWQsIHNtYWxsIGdsb3ZlLgpncF9vYmooJzAzIC8gZmFyIGFybScsIFtzaGFwZShycigtMS43MywtMS4wMywtLjg0LC4zNiwuMzIpLCdjcmVhbScpLHNoYXBlKHJyKC0xLjgsLTEuMjUsLTEuMjYsLS42NiwuMjIpLCdwZWFjaCcpLGxpbmUoWygtMS42MiwtMS4wMSksKC0xLjQ4LC0xLjAzKV0sJ2luaycsLjAxOCldLC4wMixwYXJlbnQ9cm9vdCkKIyBUb3JzbyBhbmQgY2hlc3QgZGV0YWlsLiAKZ3Bfb2JqKCcwNCAvIHRvcnNvJywgW3NoYXBlKHJyKC0xLjAzLC0xLjg1LDEuMDMsLjQ2LC40OCksJ2JsdWUnKSxzaGFwZShycigtLjgyLC0xLjU0LC44MiwtLjM2LC4zKSwnY3JlYW0nKSxzaGFwZShycigtLjU2LC0xLjIzLC41NiwtLjYyLC4yMCksJ2RlZXAnLE5vbmUpLHNoYXBlKGVsbGlwc2UoLS4yOCwtLjkzLC4wOTUsLjA5NSksJ2N5YW4nLE5vbmUpLHNoYXBlKGVsbGlwc2UoMCwtLjkzLC4wOTUsLjA5NSksJ3NhbmQnLE5vbmUpLHNoYXBlKGVsbGlwc2UoLjI4LC0uOTMsLjA5NSwuMDk1KSwncGVhY2gnLE5vbmUpLGxpbmUoWygtLjU4LC0xLjY4KSwoLjU4LC0xLjY4KV0sJ2NyZWFtJywuMDI1KV0sLjA1LHBhcmVudD1yb290KQojIE5lY2sgYW5kIGxhcmdlIGhlbG1ldC4KZ3Bfb2JqKCcwNSAvIGhlbG1ldCcsIFtzaGFwZShycigtLjQ0LC4yNywuNDQsLjg2LC4yKSwnc2xhdGUnKSxzaGFwZShycigtMS41OCwuNjQsMS41OCwyLjY4LC42OCksJ2NyZWFtJyksc2hhcGUocnIoLTEuMzEsLjk0LDEuMzEsMi40MiwuNTIpLCdkZWVwJyksc2hhcGUocnIoLTEuMTMsMS4wOSwxLjEzLDIuMjQsLjQyKSwnYmx1ZScsTm9uZSksbGluZShhcmMoMCwxLjYzLDEuMDUsLjU0LDEyMCwxODEsMjApLCdjeWFuJywuMDIyKSxzaGFwZShycigtMS43OCwxLjE4LC0xLjQ4LDEuOSwuMTMpLCdwZWFjaCcpLHNoYXBlKHJyKDEuNDgsMS4xOCwxLjc4LDEuOSwuMTMpLCdwZWFjaCcpLHNoYXBlKHJyKC0uNDUsMi42MywuNDUsMi44MywuMDgpLCdibHVlJyldLC4xMCxwYXJlbnQ9cm9vdCkKIyBFeWVicm93cy9leWUgb2JqZWN0IHBpdm90cywgaW5kZXBlbmRlbnRseSBhbmltYXRlZCBibGluay4KZXllTD1ncF9vYmooJzA2IC8gZXllIEwnLCBbc2hhcGUocnIoLS4xNywtLjI3LC4xNywuMjcsLjE2KSwnY3JlYW0nLE5vbmUpLHNoYXBlKGVsbGlwc2UoLjAzNSwuMDc1LC4wNDcsLjA3NSksJ3doaXRlJyxOb25lKV0sLjE0LCgtLjU1LDEuNzIpLHJvb3QpCmV5ZVI9Z3Bfb2JqKCcwNyAvIGV5ZSBSJywgW3NoYXBlKHJyKC0uMTcsLS4yNywuMTcsLjI3LC4xNiksJ2NyZWFtJyxOb25lKSxzaGFwZShlbGxpcHNlKC4wMzUsLjA3NSwuMDQ3LC4wNzUpLCd3aGl0ZScsTm9uZSldLC4xNCwoLjU1LDEuNzIpLHJvb3QpCmdwX29iaignMDggLyBzbWlsZScsIFtsaW5lKGFyYygwLDEuNTQsLjM1LC4yOCwyMTUsMzI1LDE4KSwnY3lhbicsLjA0MCldLC4xNDUscGFyZW50PXJvb3QpCiMgVGhlIGhhbmQvZm9yZWFybSBncm91cCBpcyBzZXBhcmF0ZSwgcGl2b3RlZCBhdCBzaG91bGRlciwgZ2VudWluZWx5IGtleWZyYW1lZC4KYXJtPWdwX29iaignMDkgLyB3YXZlIGFybScsIFtzaGFwZShbKDAsLS4xOSksKC41MiwtLjI1KSwoLjg3LC0uMSksKDEuMTUsLjMxKSwoLjk3LC41MSksKC42NiwuNDIpLCguMzgsLjIwKSwoMCwuMjApXSwnY3JlYW0nKSxzaGFwZShyciguNzMsLjIzLDEuMjUsLjgyLC4yMCksJ3BlYWNoJyksc2hhcGUocnIoLjg2LC42NywxLjA4LDEuMDUsLjA5NSksJ3BlYWNoJyksc2hhcGUocnIoMS4wNiwuNjYsMS4yNywuOTgsLjA5KSwncGVhY2gnKSxsaW5lKFsoLjkxLC43MCksKC45MSwuNDcpXSwnaW5rJywuMDE3KSxsaW5lKFsoMS4xMCwuNjgpLCgxLjEwLC40NyldLCdpbmsnLC4wMTcpLHNoYXBlKGVsbGlwc2UoLjA0NSwuMDA1LC4yNSwuMjUpLCdibHVlJyldLC4xNiwoLjkzLC0uMTMpLHJvb3QpCiMgV2hpbXNpY2FsIGJ1dCByZXN0cmFpbmVkIGdyYXBoaWMgc3BhcmtzLgpzcGFyaz1ncF9vYmooJzEwIC8gc3BhcmsnLCBbc2hhcGUoc3RhcigwLDAsLjM2LC4xMCksJ2N5YW4nLE5vbmUpLHNoYXBlKHN0YXIoLjUzLC0uMzUsLjE5LC4wNiksJ2NyZWFtJyxOb25lKV0sLjE4LCgyLjk1LDEuOSkpCmdwX29iaignMTEgLyBhY2NlbnQgc3RhcnMnLFtzaGFwZShzdGFyKC0yLjg1LDIuMjUsLjI1LC4wNyksJ2NyZWFtJyxOb25lKSxzaGFwZShzdGFyKC0zLjIwLDEuODAsLjEwNSwuMDMyKSwnY3lhbicsTm9uZSksc2hhcGUoZWxsaXBzZSgzLjAsLTEuNTUsLjA3LC4wNyksJ2NyZWFtJyxOb25lKV0sLS4yMCkKIyBDYW1lcmEgbG9va3MgZGlyZWN0bHkgb250byB0aGUgaWxsdXN0cmF0aW9uLgpjYW1EYXRhPWJweS5kYXRhLmNhbWVyYXMubmV3KCcyRCBjYW1lcmEnKTtjYW09YnB5LmRhdGEub2JqZWN0cy5uZXcoJzJEIGNhbWVyYScsY2FtRGF0YSk7c2NlbmUuY29sbGVjdGlvbi5vYmplY3RzLmxpbmsoY2FtKQpjYW0ubG9jYXRpb249KDAsMCwxMik7Y2FtLnJvdGF0aW9uX2V1bGVyPSgwLDAsMCk7Y2FtRGF0YS50eXBlPSdPUlRITyc7Y2FtRGF0YS5vcnRob19zY2FsZT0xMDtzY2VuZS5jYW1lcmE9Y2FtCmRlZiBrZXkobyxhdHRyLGZyYW1lLHZhbHVlKToKIHNldGF0dHIobyxhdHRyLHZhbHVlKTtvLmtleWZyYW1lX2luc2VydChkYXRhX3BhdGg9YXR0cixmcmFtZT1mcmFtZSkKZm9yIGYseSBpbiBbKDEsMCksKDEwLC0uMTApLCgyMCwuMTIpLCgzMiwuMDMpLCg0MiwuMTQpLCg1NSwtLjA0KSwoNzIsMCldOmtleShyb290LCdsb2NhdGlvbicsZiwoMCx5LDApKQpmb3IgZixhbmdsZSBpbiBbKDEsLTE2KSwoOSwtMTgpLCgyMSw0OCksKDI5LDI4KSwoMzksNTApLCg0OCwzMCksKDYwLDEwKSwoNzIsLTE2KV06a2V5KGFybSwncm90YXRpb25fZXVsZXInLGYsKDAsMCxtYXRoLnJhZGlhbnMoYW5nbGUpKSkKZm9yIGUgaW4gKGV5ZUwsZXllUik6CiBmb3IgZixzIGluIFsoMSwxKSwoMTMsMSksKDE1LC4xMCksKDE3LDEpLCg0MywxKSwoNDUsLjEwKSwoNDcsMSksKDcyLDEpXTprZXkoZSwnc2NhbGUnLGYsKDEscywxKSkKZm9yIGYscyBpbiBbKDEsMCksKDE4LDApLCgyNCwxLjEwKSwoMzAsLjg4KSwoMzgsMS4wNSksKDUxLC44KSwoNjMsMCksKDcyLDApXTprZXkoc3BhcmssJ3NjYWxlJyxmLChzLHMscykpCmZvciBmLGEgaW4gWygxLDApLCgxOCwwKSwoMzEsLjM1KSwoNDYsLS4yMyksKDY1LC40KSwoNzIsLjQpXTprZXkoc3BhcmssJ3JvdGF0aW9uX2V1bGVyJyxmLCgwLDAsYSkpCmZvciBvIGluIChyb290LGFybSxleWVMLGV5ZVIsc3BhcmspOgogYWN0aW9uPW8uYW5pbWF0aW9uX2RhdGEuYWN0aW9uCiBmb3IgZmMgaW4gZ2V0YXR0cihhY3Rpb24sImZjdXJ2ZXMiLFtdKToKICBmb3IgayBpbiBmYy5rZXlmcmFtZV9wb2ludHM6ay5pbnRlcnBvbGF0aW9uPSdCRVpJRVInO2suaGFuZGxlX2xlZnRfdHlwZT0nQVVUT19DTEFNUEVEJztrLmhhbmRsZV9yaWdodF90eXBlPSdBVVRPX0NMQU1QRUQnCnNjZW5lWydST1ZPUiBwcm9vZiddPSdPcmlnaW5hbCBoYW5kLWRyYXduIHZlY3RvciBjaGFyYWN0ZXI7IDExIGVkaXRhYmxlIEdyZWFzZSBQZW5jaWwgcGFydHMsIGluZGVwZW5kZW50IG1vdGlvbiBjb250cm9sczsgbm8gZXh0ZXJuYWwgYXNzZXRzIG9yIGF1ZGlvLicKb3V0Lm1rZGlyKHBhcmVudHM9VHJ1ZSxleGlzdF9vaz1UcnVlKQppZiAob3V0LydST1ZPUi1TdHVkaW8tU2NvdXQtMkQuYmxlbmQnKS5leGlzdHMoKSBvciAob3V0LydzY291dC1wb3N0ZXIucG5nJykuZXhpc3RzKCkgb3IgKG91dC8nUk9WT1ItU3R1ZGlvLVNjb3V0LTJELmJsZW5kJykuaXNfc3ltbGluaygpIG9yIChvdXQvJ3Njb3V0LXBvc3Rlci5wbmcnKS5pc19zeW1saW5rKCk6cmFpc2UgU3lzdGVtRXhpdCgnVXNlIGEgZnJlc2ggb3V0cHV0IGRpcmVjdG9yeScpCnNjZW5lLmZyYW1lX3NldCgxKTtzY2VuZS5yZW5kZXIuZmlsZXBhdGg9Jy8vZnJhbWVzL3Njb3V0XycKYnB5Lm9wcy53bS5zYXZlX2FzX21haW5maWxlKGZpbGVwYXRoPXN0cihvdXQvJ1JPVk9SLVN0dWRpby1TY291dC0yRC5ibGVuZCcpKQpzY2VuZS5mcmFtZV9zZXQoMzIpO3NjZW5lLnJlbmRlci5maWxlcGF0aD1zdHIob3V0LydzY291dC1wb3N0ZXIucG5nJyk7YnB5Lm9wcy5yZW5kZXIucmVuZGVyKHdyaXRlX3N0aWxsPVRydWUpCnByaW50KCdTQ09VVF9QT1NURVJfQ09NUExFVEUnKQo=','base64').toString('utf8')
});
const rootFixed={
 [AUDIO]:text=>text.replace(' out=a.output;out.mkdir(parents=True,exist_ok=True)',' out=a.output\n if out.is_symlink():raise SystemExit("Refusing to overwrite existing audio output")\n out.mkdir(parents=True,exist_ok=True)'),
 [SCOUT]:text=>text.replace('out.mkdir(parents=True,exist_ok=True)',"if out.is_symlink():raise SystemExit('Use a fresh output directory')\nout.mkdir(parents=True,exist_ok=True)")
};
test('distinct independently reproduced root directory symlink defects retain repaired child guard and immutable source identities',async()=>{
 const exact={ [AUDIO]:'a7ea4fbf5ac23c7671d89da2d75d179665a57622',[SCOUT]:'4867936c32b0078600ddbb046810035871e3608c' };
 const old=await run([file(AUDIO),file(SCOUT)]),current=await run([file(AUDIO,rootFixtures[AUDIO]),file(SCOUT,rootFixtures[SCOUT])]);
 assert.equal(current.length,2);assert.equal(old.length,2);
 for(const c of current){
  const rule=rootRules().find(r=>r.check===c.rule_id);
  assert.equal(blob(rootFixtures[c.path]),exact[c.path]);
  assert.equal(c.standing_rule_id,rule.id);assert.equal(c.before,rule.expectedBefore);
  assert(!old.some(x=>x.standing_rule_id===c.standing_rule_id||x.defect_fingerprint===c.defect_fingerprint));
  const actual=file(c.path,readFileSync(new URL('../'+c.path,import.meta.url),'utf8'));
  if(actual.blob_sha===exact[c.path])assert.equal((await run([actual]))[0]?.standing_rule_id,c.standing_rule_id);
  for(const unsafe of [rootFixed[c.path](rootFixtures[c.path]),rootFixtures[c.path]+'\n'+c.before+'\n',rootFixtures[c.path]+'\n# unrelated is_symlink()\n',rootFixtures[c.path].replace('.is_symlink()','.lexists()'),rootFixtures[c.path].replace(c.before,'# unrelated source drift\n'+c.before),rootFixtures[c.path].replace('out=Path(sys.argv[sys.argv.index("--")+1])','out=Path(sys.argv[sys.argv.index("--")+1])\nout=out.resolve()')].filter(x=>x!==rootFixtures[c.path]))assert.deepEqual(await run([file(c.path,unsafe)]),[]);
 }
 assert.deepEqual(await run([file(AUDIO,rootFixtures[AUDIO]),file(AUDIO,rootFixtures[AUDIO])]),[]);
 const resolved=rootFixtures[SCOUT].replace('out=Path(sys.argv[sys.argv.index("--")+1])','out=Path(sys.argv[sys.argv.index("--")+1])\nout=out.resolve()');
 assert.notEqual(resolved,rootFixtures[SCOUT]);
 assert.deepEqual(await run([file(SCOUT,resolved)]),[]);

});

function mockRootGitHub(contents,claims=clearClaims,{head=COMMIT,tree='6'.repeat(40)}={}){
 const files=Object.entries(contents).map(([path,content])=>file(path,content)),claimsSha=blob(claims),calls=[];
 const payload=(text,sha)=>({sha,encoding:'base64',content:Buffer.from(text).toString('base64'),size:Buffer.byteLength(text)});
 const send=async(url,init)=>{
  calls.push({url,method:init.method});
  if(url.endsWith('/access_tokens'))return Response.json({token:'fixture-read-token-123456789',expires_at:new Date(NOW+3600000).toISOString(),permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read',metadata:'read'}},{status:201});
  assert.equal(init.method,'GET');const api='https://api.github.com/repos/TeamRovor/rovor-video-engine';assert(url.startsWith(api));const route=url.slice(api.length);
  if(route==='')return Response.json({full_name:'TeamRovor/rovor-video-engine',private:false,visibility:'public'});
  if(route==='/git/ref/heads/main')return Response.json({object:{sha:head}});
  if(route==='/git/commits/'+head)return Response.json({sha:head,tree:{sha:tree}});
  if(route==='/git/trees/'+tree+'?recursive=1')return Response.json({sha:tree,truncated:false,tree:[...files.map(f=>({path:f.path,type:'blob',mode:'100644',sha:f.blob_sha})),{path:'coordination/tasks.json',type:'blob',mode:'100644',sha:claimsSha}]});
  if(route==='/git/blobs/'+claimsSha)return Response.json(payload(claims,claimsSha));
  const found=files.find(f=>route==='/git/blobs/'+f.blob_sha);if(found)return Response.json(payload(found.content,found.blob_sha));
  throw Error('unexpected route '+route);
 };return {send,calls};
}
test('actual standing scanner independently queues both new root findings under existing capability, claims and cap',async()=>{
 for(const scenario of ['both','fixed','claimed','stop','no-capacity']){
  const f=await gatewayFixture({rootOnly:true});try{
   const exactCurrent={...rootFixtures};
   for(const path of [AUDIO,SCOUT]){
    const actual=readFileSync(new URL('../'+path,import.meta.url),'utf8');
    const expected=path===AUDIO?'a7ea4fbf5ac23c7671d89da2d75d179665a57622':'4867936c32b0078600ddbb046810035871e3608c';
    if(blob(actual)===expected)exactCurrent[path]=actual;
   }
   const contents=scenario==='fixed'?Object.fromEntries(Object.entries(exactCurrent).map(([p,t])=>[p,rootFixed[p](t)])):exactCurrent;
   const claims=scenario==='claimed'?JSON.stringify({version:1,tasks:[{status:'active',scopes:[AUDIO,SCOUT]}]}):clearClaims;
   const mock=mockRootGitHub(contents,claims);
   if(scenario==='stop')f.sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
   if(scenario==='no-capacity')f.sqlite.exec('DELETE FROM hud_hosted_chat_presence');
   const first=await maintainRepositoryStandingProduct(f.env,NOW,mock.send);
   const second=await maintainRepositoryStandingProduct(f.env,NOW+1,mock.send);
   if(scenario==='both'){
    assert.equal(first?.status,202,JSON.stringify(first?.body));assert.equal(second?.status,202,JSON.stringify(second?.body));
    assert.equal(f.deltaRows().length,2);assert(f.deltaRows().every(r=>r.state==='queued'));
    assert.equal(new Set(f.deltaRows().map(r=>r.session_sha256)).size,2);
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,2);
    assert.equal(await maintainRepositoryStandingProduct(f.env,NOW+2,mock.send),null);
    assert.equal(f.deltaRows().length,2);
    const {prepareWalterReview}=await import('../integrations/hud-cloud/github-patch-gateway.mjs');
    for(const row of f.deltaRows()){
     const pin=f.sqlite.prepare('SELECT path,blob_sha,snippet FROM hud_github_patch_task_sources WHERE job_id=?').get(row.job_id);
     const good=rootFixed[pin.path](pin.snippet),bad=good.replace('out.is_symlink()','out.resolve().is_symlink()');
     const proposal=after=>JSON.stringify({version:1,base_commit:COMMIT,title:'Reject output directory symlink',summary:'Preserve existing child guard.',change:{path:pin.path,blob_sha:pin.blob_sha,before:pin.snippet,after}});
     const output=proposal(bad),hash=sha('sha256',output);
     f.sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',output=?,output_sha256=?,finished_at=?,actual_model='model' WHERE id=?").run(output,hash,NOW+3,row.job_id);
     assert.equal(await prepareWalterReview(f.env,row.job_id,output,hash,NOW+3,true),null);
     assert(f.sqlite.prepare('SELECT id FROM hud_cloud_workforce_jobs WHERE id=?').get('wr-'+row.job_id)===undefined);
     const live=pin.path===AUDIO?good.replace(':raise SystemExit',': raise SystemExit'):good.replace(':raise SystemExit',':\n    raise SystemExit');
     const corrected=proposal(live),correctedHash=sha('sha256',corrected);
     f.sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET output=?,output_sha256=?,finished_at=? WHERE id=?").run(corrected,correctedHash,NOW+4,row.job_id);
     const reviewer=await prepareWalterReview(f.env,row.job_id,corrected,correctedHash,NOW+4,true);
     assert(reviewer,'exact observed safe pinned proposal accepted by deterministic pre-Walter gate');
     assert.equal((await reviewer.run()).meta.changes,1);
     assert.deepEqual({...f.sqlite.prepare('SELECT employee,state,revision FROM hud_cloud_workforce_jobs WHERE id=?').get('wr-'+row.job_id)},{employee:'Walter',state:'queued',revision:correctedHash});
    }
   }else assert.equal(f.deltaRows().length,0,scenario);
   assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
   assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_direct_source_attempt_outcomes').get().n,0);
   assert(!mock.calls.some(c=>c.method!=='GET'&&!c.url.endsWith('/access_tokens')));
  }finally{f.sqlite.close();}
 }
});

test('one existing gateway wake fills at most two real independent standing slots with fresh capacity and owner/STOP fences',async()=>{
 const {githubPatchTick}=await import('../integrations/hud-cloud/github-patch-gateway.mjs');
 for(const scenario of ['both','stale','stop','owner','claimed','first-no-capacity','first-waiting']){
  const f=await gatewayFixture({rootOnly:true});try{
   const mock=mockRootGitHub(rootFixtures);
   let at=NOW,firstCommitted=false;
   const batch=f.env.DB.batch;
   if(scenario==='first-no-capacity')f.sqlite.exec('DELETE FROM hud_hosted_chat_presence');
   if(scenario==='first-waiting'){
    const prepare=f.env.DB.prepare;
    let ownerInserted=false;
    f.env.DB.prepare=function(sql){
     const stmt=prepare.call(this,sql);
     if(sql.includes('INSERT OR IGNORE INTO hud_direct_source_requests')){
      const run=stmt.run;stmt.run=async()=>{
       const result=await run();
       if(!ownerInserted&&result.meta?.changes===1){
        ownerInserted=true;
        f.sqlite.prepare("INSERT INTO hud_direct_source_requests(id,session_sha256,request_text,target,series_approved_at,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,'waiting')").run(sha('sha256','concurrent-earlier-owner'),sha('sha256','owner-session'),'Fix repository file tools/video_version_delta_qa.py:1: Improve exact video metadata handling.','repository_source_v1',NOW-1000,NOW-1,NOW+3600000);
       }
       return result;
      };
     }
     return stmt;
    };
   }
   f.env.DB.batch=async statements=>{
    const results=await batch.call(f.env.DB,statements);
    if(!firstCommitted&&f.sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-patch-src-%'").get().n===1){
     firstCommitted=true;at=NOW+60000;
     if(scenario!=='stale')f.sqlite.prepare('UPDATE hud_hosted_chat_presence SET updated_at=?,demand_until=?').run(at,at+60000);
     if(scenario==='stop')f.sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
     if(scenario==='owner'){
      const ownerSession=sha('sha256','exact-existing-owner-scope');
      f.sqlite.prepare("INSERT INTO hud_direct_source_requests(id,session_sha256,request_text,target,series_approved_at,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,'waiting')").run(sha('sha256','owner-source'),ownerSession,'Fix repository file tools/video_version_delta_qa.py:1: Improve exact video metadata handling.','repository_source_v1',NOW-1000,at,NOW+3600000);
     }
    }
    return results;
   };
   const send=async(url,init)=>{
    // After the first real atomic job reservation, a fresh snapshot can
    // observe a newly claimed second path, not reuse the first snapshot.
    if(scenario==='claimed'&&firstCommitted){
     const blocked=JSON.stringify({version:1,tasks:[{status:'active',scopes:[AUDIO,SCOUT]}]});
     return mockRootGitHub(rootFixtures,blocked,{head:'7'.repeat(40),tree:'8'.repeat(40)}).send(url,init);
    }
    return mock.send(url,init);
   };
   await githubPatchTick(f.env,NOW,send,()=>at);
   const rows=f.deltaRows();
   if(['first-no-capacity','first-waiting'].includes(scenario)){
    assert.equal(firstCommitted,false);
    assert.equal(rows.length,scenario==='first-waiting'?1:0);
    assert(rows.every(r=>r.state==='waiting'));
    const {githubPatchStatus}=await import('../integrations/hud-cloud/github-patch-gateway.mjs');
    assert.equal((await githubPatchStatus(f.env)).standing_product_discovery.state,scenario==='first-waiting'?'request_waiting':'standing_code_route_unavailable');
    continue;
   }
   assert(firstCommitted,scenario);
   if(scenario==='both'){
    assert.equal(rows.length,2,'single wake must admit both distinct real jobs');
    assert(rows.every(x=>x.state==='queued'));assert.equal(new Set(rows.map(x=>x.session_sha256)).size,2);
    const times=f.sqlite.prepare("SELECT created_at FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-patch-src-%' ORDER BY created_at").all().map(x=>x.created_at);
    assert.deepEqual(times,[NOW,at]);
    await githubPatchTick(f.env,at,send,()=>at);
    assert.equal(f.deltaRows().length,2,'persistent cap and fingerprint stop replay');
   }else assert.equal(rows.length,1,scenario);
   assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
   assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_direct_source_attempt_outcomes').get().n,0);
   assert(!mock.calls.some(c=>c.method!=='GET'&&!c.url.endsWith('/access_tokens')));
  }finally{f.sqlite.close();}
 }
});
