// Fixed public business campaign identities created by the existing approved
// objective planner. A matching ID is necessary, never sufficient: the
// native job admission, exact brief, control, lease and receipt gates remain.
export const isPublicCampaignNativeJobId=id=>/^gc-native-python-6f41e9c4a503826e0b2a8d9c0[23]0[0-3]0[0-5]0[0-7]$/.test(id||'');

// The claim and authorization checks must agree on the same exact public IDs.
export const publicCampaignNativeJobIdSql=id=>`${id} GLOB 'gc-native-python-6f41e9c4a503826e0b2a8d9c0[23]0[0-3]0[0-5]0[0-7]'`;
