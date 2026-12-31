import {serviceCatalogReference} from './project-service-catalog.mjs';
import {CREATIVE_PROJECT as creative,creativeProjectEvidence} from './creative-project-evidence.mjs';
import {clientMediaHandoffEvidence} from './client-media-handoff-evidence.mjs';
import {businessCapabilityEvidence} from './business-capability-evidence.mjs';
import {WEBSITE_PREVIEW_PROJECT as site, WEBSITE_PREVIEW_JOB as original,
 WEBSITE_PREVIEW_REPAIR_JOB as repair, projectWebsitePreviewReference} from './project-website-preview.mjs';
import {CLIENT_QUOTE_PROJECT as client, CLIENT_QUOTE_JOB as intake,CLIENT_QUOTE_PATH,clientQuoteTemplateReference} from './client-quote-workbook.mjs';
import {websiteQualityReference} from './website-copy-quality.mjs';
import {projectReviewedBusinessFiles} from './supervisor.mjs';
import {inspectProjectPacket} from './project-delivery-packet.mjs';

const delivery='gc-biz-client-operations-delivery-v1';
const specs=[
 [site,'services','Prepare the private service page','Jane','website-preview',null,'Exact authorized copy renders as safe HTML and matches the editable ZIP.'],
 [site,'copy-review','Check service claims before owner review','Walter','website-quality','services','A different provider accepts the exact draft with a verified free receipt.'],
 [site,'service-catalog','Assemble the reviewed service catalog','Walter','verified-service-catalog',null,'All four exact independent service review receipts produce one editable commercial presentation.'],
 [site,'business-toolchain','Core employee toolchain','Walter','capability-evidence',null,'Exact completed terminal build, verified public reference and independently accepted editable project file. No private app access implied.'],
 [client,'quote','Prepare the quote and asset intake workbook','Gus','client-intake',null,'Intact editable workbook tied to exact authorized intake; rejected instructions stay withheld.'],
 [client,'handoff','Prepare delivery and sign-off files','Jane','client-delivery','quote','Verified delivery milestone, signed source receipt and matching editable file.'],
 [client,'media-handoff','Media handoff files','Walter','media-handoff-evidence',null,'Exact manifest, export checklist and independently reviewed crosswalk. Actual private media access remains separate.'],
 [creative,'creative-templates','Creative planning files','Walter','creative-file-verification',null,'Exact current private scope, decision, revision, campaign and status page files.'],
 [creative,'creative-animation','Animation handoff','Walter','creative-file-verification',null,'Exact registration, round-trip, compositing and motion artifacts.'],
 [creative,'creative-commercial','Delivery acceptance checklist','Walter','creative-file-verification','creative-templates','Exact commercial acceptance checklist independently verified; no client approval implied.']
];
// A projection of existing project work. No owner prompt or model output becomes a command.
// Each resource has a single bounded lease for read-only artifact checks. Inference
// identities, attempts, review decisions and ambiguous calls stay in the job ledger.
const schema=`CREATE TABLE IF NOT EXISTS hud_project_actions (
 project_id TEXT NOT NULL, revision INTEGER NOT NULL, action TEXT NOT NULL,
 objective TEXT NOT NULL, employee TEXT NOT NULL, tool TEXT NOT NULL, dependency TEXT,
 acceptance TEXT NOT NULL, state TEXT NOT NULL, next_action TEXT NOT NULL,
 artifact_sha256 TEXT, checked_at INTEGER NOT NULL, lease TEXT, lease_until INTEGER,
 PRIMARY KEY(project_id,revision,action),
 FOREIGN KEY(project_id,revision) REFERENCES hud_project_revisions(id,revision))`;
const guard=`EXISTS(SELECT 1 FROM hud_cloud_workforce_control c JOIN hud_cloud_workforce_series s ON s.id=1
 WHERE c.id=1 AND c.enabled=1 AND s.active=1 AND s.approved_at=? AND s.approved_at<=? AND s.expires_at>?)
 AND EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=? AND p.revision=? AND p.stage='active'
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id))`;

export async function readProjectActions(db,id,revision){
 if(![site,client,creative].includes(id))return [];
 const rows=await db.prepare(`SELECT action,objective,employee,tool,dependency,acceptance,state,next_action,artifact_sha256,checked_at
 FROM hud_project_actions WHERE project_id=? AND revision=? ORDER BY dependency IS NOT NULL,action`).bind(id,revision).all();
 return rows.results;
}
const outcome=(state,next,sha=null)=>({state,next,sha});
function pending(job){
 if(!job)return outcome('ready','Check standing scope, worker contact and free capacity for the next assignment.');
 if(job.state==='queued')return outcome('queued','Await the existing hosted claim.');
 if(job.state==='running')return outcome('executing','Wait for the signed result.');
 if(job.state==='uncertain')return outcome('blocked','Reconcile the original provider receipt before any retry.');
 if(job.state==='failed'||job.human_review==='failed')return outcome('blocked','Inspect the failed assignment and scope a corrected revision.');
 return outcome('blocked','Check the saved file, project link and free receipt before advancing.');
}
async function evaluate(db,p,now,validateClient){
 if(p.id===creative)return creativeProjectEvidence(db,p,now);
 const web=p.id===site;
 const [a,b]=web?[original,repair]:[intake,delivery];
 const {results}=await db.prepare('SELECT id,state,human_review,output_sha256 FROM hud_cloud_workforce_jobs WHERE id IN (?,?)').bind(a,b).all();
 const job=id=>results.find(r=>r.id===id);
 const wait=outcome('blocked',web?'Finish the editable service page first.':'Verify the quote workbook first.');
 if(web){
  const catalog=await serviceCatalogReference(db,site,p.revision,now);
  const catalogResult=catalog?{...outcome('verified','Open the combined four-service catalog.',catalog.sha256),preview:catalog.href}:outcome('blocked','Await the four independently accepted service pages.');
  const capability=await businessCapabilityEvidence(db,p,now).catch(()=>outcome('blocked','Retry saved toolchain evidence checks on the next wake.'));
  const ref=await projectWebsitePreviewReference(db,site,now);
  if(!ref){
   const source=job(b)||job(a);
   if(!source&&p.revision<2)return [outcome('blocked','Finish the service offer and its independent checks first.'),wait,catalogResult,capability];
   return [pending(source),wait,catalogResult,capability];
  }
  const packet=await inspectProjectPacket(db,site,p.revision,now);
  const file=packet.entries?.find(e=>e.kind==='rendered_employee_website'&&e.job_id===ref.job_id&&e.output_sha256===ref.sha256);
  if(!file)return [outcome('blocked','Check service page inclusion and packet size.'),wait,catalogResult,capability];
  const checked=await websiteQualityReference(db,ref,now),review=checked?.independent_review;
  const result=!review&&job(ref.job_id)?.human_review==='passed'
   ?outcome('blocked','Owner review already recorded. Verify independent evidence separately.')
   :review?.verified&&review.verdict==='walter_accepted'
   ?outcome('verified','Walter independently checked the private service copy. Publication remains separate.',ref.sha256)
   :review?.state==='needs_review'?outcome('blocked','Resolve the independent review or verify its receipt.'):pending(review);
  return [{...outcome('verified','Open the editable service page.',file.sha256),preview:ref.href},result,catalogResult,capability];
 }
 const media=await clientMediaHandoffEvidence(db,p,now).catch(()=>outcome('blocked','Retry media handoff file verification on the next wake.'));
 if(p.revision<2)return [pending(job(a)),wait,media];
 const packet=await inspectProjectPacket(db,client,p.revision,now);
 const workbook=packet.entries?.find(e=>e.kind==='derived_client_quote_workbook'&&e.job_id===a&&e.output_sha256===job(a)?.output_sha256);
 const blank=packet.entries?.find(e=>e.kind==='blank_client_quote_template'&&e.path===CLIENT_QUOTE_PATH);
 const template=blank?await clientQuoteTemplateReference(db,client,p.revision):null;
 const first=workbook&&await validateClient(db,0,workbook.output_sha256,now)?outcome('verified','Open the intake workbook.',workbook.sha256)
  :blank&&template?.sha256===blank.sha256?outcome('verified','Open the blank quote and asset workbook. No client quote or approval is recorded.',blank.sha256)
  :null;
 if(!first)return [outcome('blocked','Restore the verified intake and workbook link.'),wait,media];
 if(p.revision<3)return [first,pending(job(b)),media];
 const file=packet.entries?.find(e=>e.kind==='derived_client_handoff'&&e.job_id===b&&e.output_sha256===p.artifact_sha256&&p.artifact_id===b);
 if(!file||!await validateClient(db,1,file.output_sha256,now))return [first,outcome('blocked','Verify delivery fields and the authorized file digest.'),media];
 // The editable private packet is not a real delivery or signed client
 // acceptance. Only Walter's existing exact independent accepted document
 // makes routine internal review complete; a pending review stays pending.
 const reviewed=(await projectReviewedBusinessFiles(db,client,p.revision).catch(()=>[]))
  .some(r=>r.id===b&&r.sha256===file.output_sha256&&r.verified===true);
 return [first,reviewed
  ?outcome('verified','Walter independently checked the editable delivery packet. No client sharing or sign-off is recorded.',file.sha256)
  :outcome('waiting_for_review','Private delivery packet saved. Walter’s independent review is still pending.',file.sha256),media];
}

export async function reconcileProjectActions(db,now,validateClient){
 const series=await db.prepare(`SELECT s.approved_at FROM hud_cloud_workforce_series s JOIN hud_cloud_workforce_control c ON c.id=1
 WHERE s.id=1 AND c.enabled=1 AND s.active=1 AND s.approved_at<=? AND s.expires_at>?`).bind(now,now).first();
 if(!series)return [];
 await db.prepare(schema).run();
 const actions=[];
 for(const id of [site,client,creative]){
  const p=await db.prepare('SELECT id,revision,stage,artifact_id,artifact_sha256 FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(id).first();
  if(p?.stage!=='active')continue;
  const spec=specs.filter(row=>row[0]===id),token=crypto.randomUUID(),args=[series.approved_at,now,now,id,p.revision];
  // Acquire the entire pair together even if a previous wake lost one lease.
  const acquire=spec.map(([,key,title,employee,tool,dep,criteria])=>db.prepare(`INSERT INTO hud_project_actions
   SELECT ?,?,?,?,?,?,?,?,'executing','Checking private files.',NULL,?,?,? WHERE ${guard}
   AND NOT EXISTS(SELECT 1 FROM hud_project_actions WHERE project_id=? AND revision=?
    AND (checked_at>? OR (lease IS NOT NULL AND lease<>? AND lease_until>?)))
   ON CONFLICT(project_id,revision,action) DO UPDATE SET lease=excluded.lease,lease_until=excluded.lease_until
   WHERE (lease IS NULL OR lease_until<=?) AND checked_at<=?`)
   .bind(id,p.revision,key,title,employee,tool,dep,criteria,now,token,now+60000,...args,id,p.revision,now,token,now,now,now));
  const locks=await db.batch(acquire);
  if(!locks.every(r=>r.meta.changes===1))continue;
  let results;
  try{results=await evaluate(db,p,now,validateClient);}
  catch{results=spec.map(()=>outcome('blocked','Retry private artifact verification on the next wake.'));}
  const writes=results.map((r,i)=>db.prepare(`UPDATE hud_project_actions SET state=?,next_action=?,artifact_sha256=?,checked_at=?,lease=NULL,lease_until=NULL
   WHERE project_id=? AND revision=? AND action=? AND lease=? AND ${guard}`)
   .bind(r.state,r.next,r.sha,now,id,p.revision,spec[i][1],token,...args));
  const saved=await db.batch(writes);
  if(saved.every(r=>r.meta.changes===1))actions.push(...results.map((r,i)=>({action:spec[i][1],state:r.state,next_action:r.next,preview:r.preview})));
 }
 return actions;
}

// Only the priority of existing executors is influenced by the backlog.
// Every executor rechecks the latest scope, job identity and STOP at admission.
export async function prioritizeActions(db,stages){
 let rows=[];
 try{const result=await db.prepare(`SELECT a.action FROM hud_project_actions a JOIN hud_project_revisions p
 ON p.id=a.project_id AND p.revision=a.revision WHERE p.stage='active' AND a.state='ready'
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 AND (a.dependency IS NULL OR EXISTS(SELECT 1 FROM hud_project_actions dep
 WHERE dep.project_id=a.project_id AND dep.revision=a.revision AND dep.action=a.dependency AND dep.state='verified'))
 ORDER BY CASE p.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
 CASE WHEN a.project_id=? THEN 0 ELSE 1 END, a.checked_at LIMIT 4`).bind(site).all();
  if(Array.isArray(result?.results))rows=result.results;
 }catch{/* Preserve the same core order even if optional action priorities cannot be read. */}
 const selected=new Set(['system_project','client_operations']);
 for(const row of rows){
  const action=row?.action;
  if(action==='services')for(const name of ['initial_business','quality_review','next_business','website_repair'])selected.add(name);
  if(action==='copy-review')selected.add('website_quality');
  if(action==='quote'||action==='handoff')selected.add('client_operations_next');
 }
 // Explicit ready project actions retain precedence. Clear stale discovery,
 // independent reviews, recovered dependencies and the one-time project seed
 // before replenishment.
 // Then give the current canonical objective a chance before unprioritized
 // legacy producers and large media/archive maintenance. All stages still run.
 for(const name of ['discovery_recovery','supervisor_review','template_recovery','initial_business','objective_replenishment'])selected.add(name);
 const order=[...selected];
 const rank=([key])=>selected.has(key)?order.indexOf(key):order.length;
 return [...stages].sort((a,b)=>rank(a)-rank(b));
}
