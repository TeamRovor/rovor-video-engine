import {COMMERCIAL_TITLE} from './native-commercial.mjs';
import {MEDIA_MAX_BYTES,MEDIA_TITLE,GRAPHICS_TITLE,GRAPHICS_REVISION_TITLE} from './native-media.mjs';
import {ORIGINAL_AUDIO_BYTES,ORIGINAL_AUDIO_TITLE} from './original-audio.mjs';
import {BACKGROUND_MUSIC_BYTES,BACKGROUND_MUSIC_TITLE} from './background-music.mjs';
import {ownerArtifactRejectedSql,supervisorReviewProofSql,supervisorRequiresCorrectionSql} from './supervisor-policy.mjs';
import {WEBSITE_QUALITY_REVIEW_IDS,websiteQualityReference} from './website-copy-quality.mjs';
import {nativeOwnerTitleSql} from './native-python-tools.mjs';
import {servicePageRecoveryRecipe,SERVICE_RECOVERY_VERSION} from './service-page-recovery.mjs';
import {recoveredServiceReview,failedArtifactRecoveryFile} from './failed-artifact-recovery.mjs';
import {PORTFOLIO_JOB,PORTFOLIO_PROJECT,projectPortfolioPreviewReference,MOTION_EDITION_LIMIT,MOTION_EDITION_TITLE} from './project-portfolio-preview.mjs';
// Private read-only index of actual persisted workforce deliverables. It does
// not grant storage credentials, acceptance, inference or download permission.
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/,HASH=/^[a-f0-9]{64}$/;
export const ARTIFACT_PAGE_SIZE=24;
const ret=(status,body)=>({status,body});
// A text review binds the original output digest, not a native artifact digest.
const textReview=(accepted)=>`EXISTS(SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs verdict ON verdict.id=sr.reviewer_id WHERE sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND (sr.artifact_sha256 IS NULL OR sr.artifact_sha256=j.output_sha256) AND ${supervisorReviewProofSql('sr')} AND ${accepted?`verdict.error_code='walter_accepted' AND NOT ${supervisorRequiresCorrectionSql('sr','verdict')}`:supervisorRequiresCorrectionSql('sr','verdict')})`;
// Recovered commercial pages are not ready merely because their HTML exists.
// Check the separate exact Walter receipt before ready-view pagination. The
// displayed candidate is subsequently revalidated against its immutable bytes.
const recoveredReviewState=`CASE WHEN r.recipe_version='${SERVICE_RECOVERY_VERSION}' THEN CASE WHEN EXISTS(
 SELECT 1 FROM hud_cloud_workforce_jobs w
 JOIN hud_hosted_workforce_usage u ON u.job_id=w.id AND u.output_sha256=w.output_sha256 AND u.actual_model=w.actual_model AND u.recorded_at=w.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=w.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE w.id='wr-service-recovery-'||r.id AND w.task_id=r.id AND w.revision=r.sha256 AND w.employee='Walter' AND w.kind='checklist' AND w.state='needs_review' AND w.error_code='walter_accepted' AND w.human_review<>'failed' AND length(w.output_sha256)=64)
 THEN 'accepted' ELSE 'pending' END ELSE NULL END`;
// Shared native file visibility proof for both Files and global Find.
// This metadata query does not retrieve or expose the native file bytes.
const nativeVisibleSql=`a.state='complete' AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.human_review<>'failed' AND NOT ${ownerArtifactRejectedSql('j','a.artifact_sha256')} AND a.image='sha256:8f4d8ec8d5b2dfa4e337d6d8daf296a1f71203635ba2a1986873e3f617ec8391' AND a.finished_at<=? AND a.bytes BETWEEN 1 AND 22000`;
export async function nativeSearchFileMetadata(db,ids,now=Date.now()){
 if(!Array.isArray(ids)||ids.length>9||ids.some(id=>!/^gc-native-python-[a-f0-9]{32}$/.test(id)))return new Map();
 if(!ids.length)return new Map();
 try{
  const {results=[]}=await db.prepare(`SELECT n.job_id,a.artifact_sha256,a.bytes,n.artifact_type
   FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts a ON a.id=n.id JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id
   WHERE ${nativeVisibleSql} AND n.job_id IN (SELECT value FROM json_each(?))`).bind(now,JSON.stringify(ids)).all();
  return new Map(results.filter(r=>ids.includes(r.job_id)&&HASH.test(r.artifact_sha256||'')&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&r.bytes<=22000&&['csv','html','svg'].includes(r.artifact_type)).map(r=>[r.job_id,{file_sha:r.artifact_sha256,file_bytes:r.bytes}]));
 }catch{return new Map();}
}
export async function listArtifacts(db,params,now=Date.now()){
 const keys=[...params.keys()],query=params.get('q')||'',at=params.get('before_at'),id=params.get('before_id'),view=params.get('view');
 if(keys.some(k=>!['q','before_at','before_id','view'].includes(k))||new Set(keys).size!==keys.length||
    (view!==null&&!['ready','all'].includes(view))||query.length>80||/[\x00-\x1f\x7f]/.test(query)||((at===null)!==(id===null))||
    (at!==null&&(!/^[1-9][0-9]{0,15}$/.test(at)||!Number.isSafeInteger(+at)||+at>now||!ID.test(id))))
  return ret(400,{error:'invalid_artifact_query'});
 try{
  // Stable keyset pagination, including ties. Bound the response, never emit
  // output/prompt text. Search is literal metadata only, not content search.
  const q=query.trim(),legacyAccepted=[];
  // Older website copy reviews use a distinct exact verified receipt path.
  // Only explicit owner library views need this optional bounded lookup.
  if(view!==null){
   const ids=WEBSITE_QUALITY_REVIEW_IDS.map(id=>id.slice(3)),legacy=(await db.prepare('SELECT id,output_sha256 FROM hud_cloud_workforce_jobs WHERE id IN ('+ids.map(()=>'?').join(',')+') AND state=\'needs_review\' AND human_review<>\'failed\'').bind(...ids).all()).results||[];
   for(const r of legacy){const checked=await websiteQualityReference(db,{job_id:r.id,sha256:r.output_sha256},now);if(checked?.independent_review?.verified===true&&checked.independent_review.verdict==='walter_accepted')legacyAccepted.push(r.id+':'+r.output_sha256);}
  }
  const readyPortfolio=view==='ready'?await projectPortfolioPreviewReference(db,PORTFOLIO_PROJECT,now):null;
  const rows=(await db.prepare(`WITH originals AS (
   SELECT j.id,j.title,j.employee,j.finished_at,j.output_sha256,j.human_review,LENGTH(CAST(j.output AS BLOB)) AS bytes,NULL AS artifact_type,
   CASE WHEN ${textReview(true)} OR j.id||':'||j.output_sha256 IN (SELECT value FROM json_each(?)) THEN 'accepted' ELSE NULL END AS review_state
   FROM hud_cloud_workforce_jobs j WHERE state='needs_review' AND finished_at IS NOT NULL AND finished_at>0 AND finished_at<=?
   -- Only owner-visible results consume file pages. The original technical
   -- records and their independently saved native files remain untouched.
   AND id NOT LIKE 'wr-%' AND id NOT LIKE 'gc-patch-src-%' AND id NOT LIKE 'gc-native-src-%'
   AND id NOT LIKE 'gc-native-terminal-%' AND id NOT LIKE 'gc-native-python-%' AND id NOT LIKE 'gc-rec-%'
   AND id<>'gc-agent-code-tool' AND id NOT LIKE 'gc-agent-code-tool-%'
   AND kind NOT IN ('patch','code_review') AND COALESCE(error_code,'')<>'native_tool_call_recorded'
   AND human_review<>'failed' AND NOT ${ownerArtifactRejectedSql('j','j.output_sha256')} AND NOT ${textReview(false)}
   AND length(output_sha256)=64 AND output_sha256 NOT GLOB '*[^0-9a-f]*'
   AND output IS NOT NULL AND length(output)>0 AND length(output)<=30000
   AND LENGTH(CAST(output AS BLOB))<=120000
   UNION ALL
   SELECT n.job_id,${nativeOwnerTitleSql('j','n')},n.employee,a.finished_at,a.artifact_sha256,j.human_review,a.bytes,n.artifact_type,NULL
   FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts a ON a.id=n.id JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id
   WHERE ${nativeVisibleSql}
   UNION ALL
   SELECT t.id,CASE WHEN ch.id IS NOT NULL THEN 'Original 3D character · Blender and GLB' WHEN pp.id IS NOT NULL THEN 'Portrait Blender product motion clip' WHEN mp.id IS NOT NULL THEN 'Original Blender product motion clip' WHEN cp.id IS NOT NULL THEN 'Blender-to-2D compositing handoff' ELSE CASE s.profile WHEN 'product_pedestal' THEN 'Editable Blender product pedestal'
     WHEN 'editorial_tunnel' THEN 'Editable Blender editorial tunnel' ELSE 'Editable Blender orbital studio' END END,
     COALESCE(n.employee,'Creative Production'),a.saved_at,a.sha256,'not_recorded',a.bytes,'blender_archive',NULL
   FROM hud_public_terminal_tasks_v4 t JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id
   LEFT JOIN hud_blender_scene_profiles s ON s.id=t.id
   LEFT JOIN hud_blender_character_profiles ch ON ch.id=t.id
   LEFT JOIN hud_blender_composite_profiles cp ON cp.id=t.id
   LEFT JOIN hud_blender_motion_profiles mp ON mp.id=t.id
   LEFT JOIN hud_blender_portrait_profiles pp ON pp.id=t.id
   LEFT JOIN hud_native_terminal_requests_v2 n ON n.id=t.id AND n.operation=t.operation
   WHERE t.operation='blender_studio_scene' AND t.state='complete' AND a.state='saved'
    AND a.artifact_id=t.artifact_id AND a.bytes=t.artifact_bytes AND t.artifact_digest='sha256:'||a.sha256
    AND a.saved_at>0 AND a.saved_at<=? AND a.bytes BETWEEN 22 AND 2097152
    AND length(a.sha256)=64 AND a.sha256 NOT GLOB '*[^a-f0-9]*'
    AND (s.profile IS NULL OR s.profile IN ('product_pedestal','editorial_tunnel'))
   UNION ALL
   SELECT t.id,CASE t.operation WHEN 'website_starter_kit' THEN 'Editable website starter kit'
     WHEN 'brand_asset_kit' THEN 'ROVOR brand vector kit' WHEN 'brand_motion_clip' THEN 'ROVOR brand motion clip'
     WHEN 'brand_raster_kit' THEN 'ROVOR brand raster kit' END,
     CASE WHEN t.operation='website_starter_kit' THEN 'Web Studio' ELSE 'Creative Studio' END,
     a.saved_at,a.sha256,'not_recorded',a.bytes,'terminal_archive',NULL
   FROM hud_public_terminal_tasks_v4 t JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id
   WHERE t.operation IN ('website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit')
    AND t.state='complete' AND a.state='saved' AND t.run_id>0 AND t.artifact_id>0 AND length(t.commit_sha)=40 AND a.artifact_id=t.artifact_id AND a.bytes=t.artifact_bytes
    AND t.artifact_digest='sha256:'||a.sha256 AND a.saved_at>0 AND a.saved_at<=? AND a.bytes BETWEEN 22 AND 131072
    AND length(a.sha256)=64 AND a.sha256 NOT GLOB '*[^a-f0-9]*'
   UNION ALL
   SELECT r.id,r.title,'ROVOR Recovery',r.saved_at,r.sha256,'not_recorded',r.bytes,'recovered_csv',NULL
   FROM hud_project_recovered_templates r WHERE r.saved_at>0 AND r.saved_at<=? AND r.bytes BETWEEN 1 AND 22000
    AND length(r.sha256)=64 AND r.sha256 NOT GLOB '*[^a-f0-9]*'
   UNION ALL
   SELECT r.id,r.title,'ROVOR Recovery',r.saved_at,r.sha256,'not_recorded',r.bytes,'recovered_'||r.artifact_type,${recoveredReviewState}
   FROM hud_project_failed_artifact_recoveries r WHERE r.artifact_type IN ('csv','html') AND r.saved_at>0 AND r.saved_at<=? AND r.bytes BETWEEN 1 AND 22000
    AND length(r.sha256)=64 AND r.sha256 NOT GLOB '*[^a-f0-9]*'
   UNION ALL
   SELECT m.id,m.title,'ROVOR Studio',m.saved_at,m.sha256,'not_recorded',m.bytes,'portfolio_html',NULL
   FROM hud_project_motion_portfolio_editions m WHERE m.saved_at>0 AND m.saved_at<=? AND m.bytes BETWEEN 1000 AND ${MOTION_EDITION_LIMIT}
    AND length(m.sha256)=64 AND m.sha256 NOT GLOB '*[^0-9a-f]*'
   UNION ALL
   SELECT o.id,o.title,'ROVOR Audio Studio',o.saved_at,o.sha256,'not_recorded',o.bytes,'audio_wav',NULL
   FROM hud_project_original_audio o WHERE o.saved_at>0 AND o.saved_at<=? AND o.bytes=${ORIGINAL_AUDIO_BYTES}
    AND length(o.sha256)=64 AND o.sha256 NOT GLOB '*[^0-9a-f]*'
   UNION ALL
   SELECT o.id,o.title,'ROVOR Audio Studio',o.saved_at,o.sha256,'not_recorded',o.bytes,'audio_wav',NULL
   FROM hud_background_music o WHERE o.saved_at>0 AND o.saved_at<=? AND o.bytes IN (${BACKGROUND_MUSIC_BYTES.join(',')})
    AND length(o.sha256)=64 AND o.sha256 NOT GLOB '*[^a-f0-9]*'
   UNION ALL
   SELECT v.id,CASE WHEN v.source='original-brand-narration-v1' THEN 'Original brand narration' ELSE 'Voice studio narration' END,'ROVOR Voice Studio',v.finished_at,v.sha256,'not_recorded',v.bytes,'voice_wav',NULL
   FROM hud_native_voice_jobs v WHERE v.state='complete' AND v.finished_at>0 AND v.finished_at<=? AND v.bytes BETWEEN 4844 AND 576044
    AND length(v.sha256)=64 AND v.sha256 NOT GLOB '*[^0-9a-f]*'
   UNION ALL SELECT m.id,'${MEDIA_TITLE}','Jane',m.finished_at,m.sha256,'not_recorded',m.bytes,'media_mp4',NULL
   FROM hud_project_muxed_media m WHERE m.state='complete' AND m.finished_at>0 AND m.finished_at<=? AND m.bytes BETWEEN 4096 AND ${MEDIA_MAX_BYTES}
    AND length(m.sha256)=64 AND m.sha256 NOT GLOB '*[^0-9a-f]*'
   UNION ALL SELECT g.id,'${GRAPHICS_TITLE}','ROVOR Creative Studio',g.finished_at,g.sha256,'not_recorded',g.bytes,'media_mp4',NULL
   FROM hud_project_graphics_media g WHERE g.state='complete' AND g.finished_at>0 AND g.finished_at<=? AND g.bytes BETWEEN 4096 AND ${MEDIA_MAX_BYTES}
    AND length(g.sha256)=64 AND g.sha256 NOT GLOB '*[^0-9a-f]*'
   UNION ALL SELECT v.id,'${GRAPHICS_REVISION_TITLE}','ROVOR Creative Studio',v.saved_at,v.sha256,'not_recorded',v.bytes,'media_mp4',NULL
   FROM hud_project_graphics_revisions v WHERE v.saved_at>0 AND v.saved_at<=? AND v.bytes BETWEEN 4096 AND ${MEDIA_MAX_BYTES}
    AND length(v.sha256)=64 AND v.sha256 NOT GLOB '*[^0-9a-f]*'
   UNION ALL SELECT c.id,'${COMMERCIAL_TITLE}','ROVOR Creative Studio',c.finished_at,c.sha256,'not_recorded',c.bytes,'media_mp4',NULL
   FROM hud_commercial_requests c WHERE c.state='complete' AND c.finished_at>0 AND c.finished_at<=? AND c.bytes BETWEEN 4096 AND ${MEDIA_MAX_BYTES}
    AND length(c.sha256)=64 AND c.sha256 NOT GLOB '*[^0-9a-f]*')
   SELECT * FROM originals WHERE (?='' OR instr(lower(title),lower(?))>0 OR instr(lower(employee),lower(?))>0 OR instr(id,lower(?))>0 OR (lower(?)='motion clip' AND artifact_type='media_mp4'))
   AND (? IS NULL OR ?='all' OR (artifact_type IS NOT NULL AND COALESCE(review_state,'accepted')='accepted') OR human_review='passed' OR review_state='accepted' OR id||':'||output_sha256=?)${view==='ready'?" AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs c WHERE c.id=originals.id AND c.task_id LIKE 'service-catalog-campaign-%')":""}
   AND (? IS NULL OR finished_at<? OR (finished_at=? AND id<?))
   ORDER BY finished_at DESC,id DESC LIMIT ?`).bind(JSON.stringify(legacyAccepted),now,now,now,now,now,now,now,now,now,now,now,now,now,now,q,q,q,q,q,view,view,readyPortfolio?.job_id+':'+readyPortfolio?.sha256,at===null?null:+at,+at,+at,id,ARTIFACT_PAGE_SIZE+1).all()).results;
  if(!Array.isArray(rows)||rows.length>ARTIFACT_PAGE_SIZE+1||rows.some(r=>typeof r.id!=='string'||!ID.test(r.id)||typeof r.output_sha256!=='string'||!HASH.test(r.output_sha256)||
   typeof r.title!=='string'||!r.title.trim()||r.title.length>180||typeof r.employee!=='string'||!r.employee.trim()||r.employee.length>50||
   !Number.isSafeInteger(r.finished_at)||r.finished_at<=0||r.finished_at>now||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>(r.artifact_type==='blender_archive'?2097152:r.artifact_type==='terminal_archive'?131072:r.artifact_type==='portfolio_html'?MOTION_EDITION_LIMIT:r.artifact_type==='audio_wav'?Math.max(ORIGINAL_AUDIO_BYTES,...BACKGROUND_MUSIC_BYTES):r.artifact_type==='voice_wav'?576044:r.artifact_type==='media_mp4'?MEDIA_MAX_BYTES:120000)||
   ['blender_archive','terminal_archive'].includes(r.artifact_type)&&(!/^[a-f0-9]{32}$/.test(r.id)||r.bytes<22)||['recovered_csv','recovered_html'].includes(r.artifact_type)&&(!/^[a-f0-9]{32}$/.test(r.id)||r.bytes>22000)||
   r.artifact_type==='audio_wav'&&(!/^[a-f0-9]{32}$/.test(r.id)||!((r.title===ORIGINAL_AUDIO_TITLE&&r.bytes===ORIGINAL_AUDIO_BYTES)||(r.title===BACKGROUND_MUSIC_TITLE&&BACKGROUND_MUSIC_BYTES.includes(r.bytes))))||r.artifact_type==='voice_wav'&&(!/^[a-f0-9]{32}$/.test(r.id)||!['Original brand narration','Voice studio narration'].includes(r.title)||r.bytes<4844)||r.artifact_type==='media_mp4'&&(!/^[a-f0-9]{32}$/.test(r.id)||![MEDIA_TITLE,GRAPHICS_TITLE,GRAPHICS_REVISION_TITLE,COMMERCIAL_TITLE].includes(r.title)||r.bytes<4096)||r.artifact_type==='portfolio_html'&&(!/^motion-edition-[a-f0-9]{32}$/.test(r.id)||r.title!==MOTION_EDITION_TITLE||r.bytes<1000)||!['not_recorded','passed','failed'].includes(r.human_review)))return ret(503,{error:'artifact_index_invalid'});
  const items=rows.slice(0,ARTIFACT_PAGE_SIZE).map(r=>{const {artifact_type,review_state,...rest}=r;return {...rest,...(artifact_type===null?{}:{artifact_type}),...(review_state==='accepted'?{review_state}: {})};}),last=items.at(-1);
  for(const item of items){
   if(item.artifact_type!=='recovered_html'||item.review_state!=='accepted')continue;
   const row=await db.prepare('SELECT task_id,recipe_version,id,sha256 FROM hud_project_failed_artifact_recoveries WHERE id=? AND sha256=?').bind(item.id,item.output_sha256).first();
   const recipe=row&&servicePageRecoveryRecipe(row.task_id,row.recipe_version),review=recipe&&await recoveredServiceReview(db,row,recipe);
   const file=review?.verified&&review.verdict==='walter_accepted'&&await failedArtifactRecoveryFile(db,item.id,item.output_sha256,true);
   if(!file){if(view==='ready')return ret(503,{error:'artifact_index_unavailable'});delete item.review_state;continue;}
   item.title=item.title.replace(' · review pending','');
  }
  for(const item of items)if(item.artifact_type==='portfolio_html')item.portfolio_preview='/api/hud/projects/website-preview/'+PORTFOLIO_PROJECT+'/'+item.id+'/'+item.output_sha256;
  const portfolio=items.find(r=>r.id===PORTFOLIO_JOB);
  if(portfolio){const ref=readyPortfolio??await projectPortfolioPreviewReference(db,PORTFOLIO_PROJECT,now);if(ref?.sha256===portfolio.output_sha256){portfolio.portfolio_preview=ref.href;portfolio.title='Original studio portfolio';}}
  return ret(200,{source:'private_d1_artifact_index',observed_at:now,query:q,...(view===null?{}:{view}),items,
   next:rows.length>ARTIFACT_PAGE_SIZE?{before_at:last.finished_at,before_id:last.id}:null});
 }catch{return ret(503,{error:'private_artifact_index_unavailable'});}
}
