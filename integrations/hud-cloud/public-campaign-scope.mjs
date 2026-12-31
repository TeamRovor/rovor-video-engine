// Fixed public business campaign identities created by the existing approved
// objective planner. A matching ID is necessary, never sufficient: the
// native job admission, exact brief, control, lease and receipt gates remain.
export const isPublicCampaignNativeJobId=id=>/^gc-native-python-6f41e9c4a503826e0b2a8d9c0[23]0[0-3]0[0-5]0[0-7]$/.test(id||'');

// The claim and authorization checks must agree on the same exact public IDs.
export const publicCampaignNativeJobIdSql=id=>`${id} GLOB 'gc-native-python-6f41e9c4a503826e0b2a8d9c0[23]0[0-3]0[0-5]0[0-7]'`;

// GitHub source packets are public only after the gateway pinned exact source.
// The ID shape admits a candidate route; SQL at both claim and authorization
// also proves the immutable source row, including for the separate reviewer.
export const publicRepositoryPatchJobId=id=>typeof id==='string'&&/^(?:gc-patch-src-|wr-gc-patch-src-)[a-f0-9]{40}$/.test(id);
// Normalize only the candidate, not every row of the growing source ledger.
// The original reviewer subquery computed 'wr-'||job_id for all saved pins;
// this uses the existing job_id primary-key index for both job shapes.
// CASE also makes the SQL shape check match the strict JS classifier. Keep
// the outer id expression outside the subquery (unqualified job_id is used
// by some authorization callers and must never bind to src.job_id).
export const publicRepositoryPatchJobIdSql=id=>`COALESCE((CASE
 WHEN substr(${id},1,13)='gc-patch-src-' AND length(${id})=53 AND length(CAST(${id} AS BLOB))=53 AND substr(${id},14) NOT GLOB '*[^0-9a-f]*' THEN ${id}
 WHEN substr(${id},1,16)='wr-gc-patch-src-' AND length(${id})=56 AND length(CAST(${id} AS BLOB))=56 AND substr(${id},17) NOT GLOB '*[^0-9a-f]*' THEN substr(${id},4)
 ELSE NULL END) IN (SELECT src.job_id FROM hud_github_patch_task_sources src),0)`;
