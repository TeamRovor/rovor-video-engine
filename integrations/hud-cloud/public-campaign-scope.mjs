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
export const publicRepositoryPatchJobIdSql=id=>`((${id} LIKE 'gc-patch-src-%' AND length(${id})=53 AND ${id} IN (SELECT src.job_id FROM hud_github_patch_task_sources src)) OR (${id} LIKE 'wr-gc-patch-src-%' AND length(${id})=56 AND ${id} IN (SELECT 'wr-'||src.job_id FROM hud_github_patch_task_sources src)))`;
